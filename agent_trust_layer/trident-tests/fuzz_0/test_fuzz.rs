//! Trident fuzz harness for `agent_trust_layer`.
//!
//! Drives the full lifecycle (initialize_treasury -> deposit -> register_agent ->
//! create_compartment -> set_policy -> agent_spend / request_human_approval +
//! approve_spend -> close_compartment) with fuzzed amounts, policy params, nonces
//! and account permutations, and asserts money-safety INVARIANTS after every op.
//!
//! Any invariant break is a `panic!`/`assert!` which Trident catches via
//! catch_unwind and reports as a crash together with the reproducing seed.
//!
//! Invariants encoded (see `assert_*` helpers and the per-flow checks):
//!   I1 Conservation      - sum over every token account in the system is constant
//!                          (== total minted). The program never mints value.
//!   I2 Blast-radius      - only the accounts a given op is allowed to touch change;
//!                          in particular an agent op never reduces the treasury ATA
//!                          or another compartment's ATA.
//!   I3 Cap safety        - after a settled spend, policy.spent_in_window never
//!                          exceeds spend_cap_per_period.
//!   I4 Per-tx safety     - a settled `agent_spend` never moves more than
//!                          max_amount_per_tx.
//!   I5 Threshold gate    - a settled `agent_spend` never moves more than
//!                          approval_threshold (above-threshold must use approval).
//!   I6 Exact settlement  - a settled transfer moves exactly `amount`:
//!                          source -= amount, destination += amount.
//!   I7 Reputation monotonic - total_settled / spend_count / violations_blocked only
//!                          increase; total_settled == cumulative settled amount.
//!   I8 No panic / no overflow - guaranteed by the harness (checked math in program).

use fuzz_accounts::*;
use trident_fuzz::fuzzing::*;
mod fuzz_accounts;
mod types;
use types::agent_trust_layer::program_id;
use types::*;

const SPL_TOKEN: Pubkey = pubkey!("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const DECIMALS: u8 = 6;
const DISC: usize = 8;

/// Total tokens minted into the closed system at setup. Conservation must hold
/// against this constant on every iteration/flow.
const TOTAL_SUPPLY: u64 = 1_000_000_000_000;
/// How much of the supply is deposited into the treasury at setup.
const TREASURY_DEPOSIT: u64 = 600_000_000_000;

#[derive(Clone)]
struct AgentCtx {
    agent: Pubkey,
    reputation: Pubkey,
    compartment: Pubkey,
    compartment_ata: Pubkey,
    policy: Pubkey,
    human_cosigner: Pubkey,
    // last observed reputation counters (monotonicity model)
    prev_settled: u64,
    prev_count: u64,
    prev_blocked: u64,
}

#[derive(Default)]
struct Model {
    ready: bool,
    mint: Pubkey,
    org: Pubkey,
    treasury: Pubkey,
    treasury_ata: Pubkey,
    depositor_ata: Pubkey,
    agents: Vec<AgentCtx>,
    dest_owners: Vec<Pubkey>,
    dest_atas: Vec<Pubkey>,
    /// Every token account holding the mint. Sum is the conserved quantity.
    all_atas: Vec<Pubkey>,
}

#[derive(FuzzTestMethods)]
struct FuzzTest {
    trident: Trident,
    fuzz_accounts: AccountAddresses,
    model: Model,
}

#[flow_executor]
impl FuzzTest {
    fn new() -> Self {
        Self {
            trident: Trident::default(),
            fuzz_accounts: AccountAddresses::default(),
            model: Model::default(),
        }
    }

    // -----------------------------------------------------------------------
    // Setup (runs once per iteration; SVM accounts are cleared between them)
    // -----------------------------------------------------------------------
    #[init]
    fn start(&mut self) {
        let payer = self.trident.payer().pubkey();
        self.trident.airdrop(&payer, 1_000_000 * LAMPORTS_PER_SOL);
        // Deterministic non-zero clock so window math is exercised.
        self.trident.warp_to_timestamp(1_000_000);

        let mint = self.trident.random_pubkey();
        let org = self.trident.random_pubkey();
        let depositor = self.trident.random_pubkey();
        // `org_authority` is the `payer` for treasury/compartment/policy inits, so it
        // must hold lamports (the tx fee-payer is separate).
        self.trident.airdrop(&org, 1_000 * LAMPORTS_PER_SOL);

        // Mint + depositor ATA, mint the whole supply to the depositor.
        let ixs = self.trident.initialize_mint(&payer, &mint, DECIMALS, &payer, None);
        self.send(&ixs, "setup_mint");
        let ata_ix = self
            .trident
            .initialize_associated_token_account(&payer, &mint, &depositor);
        self.send(&[ata_ix], "setup_depositor_ata");
        let depositor_ata = self.trident.get_associated_token_address(&mint, &depositor, &SPL_TOKEN);
        let mint_ix = self.trident.mint_to(&depositor_ata, &mint, &payer, TOTAL_SUPPLY);
        self.send(&[mint_ix], "setup_mint_to");

        // Treasury + treasury ATA.
        let (treasury, _tb) =
            self.trident.find_program_address(&[b"treasury", org.as_ref()], &program_id());
        let treasury_ata = self.trident.get_associated_token_address(&mint, &treasury, &SPL_TOKEN);
        let init_treasury = agent_trust_layer::InitializeTreasuryInstruction::data(
            agent_trust_layer::InitializeTreasuryInstructionData::new(),
        )
        .accounts(agent_trust_layer::InitializeTreasuryInstructionAccounts::new(
            org, treasury, mint, treasury_ata, SPL_TOKEN,
        ))
        .instruction();
        self.send(&[init_treasury], "initialize_treasury");

        // Fund the treasury.
        let deposit = agent_trust_layer::DepositInstruction::data(
            agent_trust_layer::DepositInstructionData::new(TREASURY_DEPOSIT),
        )
        .accounts(agent_trust_layer::DepositInstructionAccounts::new(
            depositor, depositor_ata, treasury, treasury_ata, mint, SPL_TOKEN,
        ))
        .instruction();
        self.send(&[deposit], "deposit");

        // Two destination owners + ATAs.
        let mut dest_owners = Vec::new();
        let mut dest_atas = Vec::new();
        for _ in 0..2 {
            let owner = self.trident.random_pubkey();
            let ix = self
                .trident
                .initialize_associated_token_account(&payer, &mint, &owner);
            self.send(&[ix], "setup_dest_ata");
            dest_owners.push(owner);
            dest_atas.push(self.trident.get_associated_token_address(&mint, &owner, &SPL_TOKEN));
        }

        // Two agents, each registered + given a funded compartment with a fuzzed policy.
        let mut agents = Vec::new();
        let mut all_atas = vec![depositor_ata, treasury_ata];
        for _ in 0..2 {
            let agent = self.trident.random_pubkey();
            let cosigner = self.trident.random_pubkey();
            let (reputation, _) =
                self.trident.find_program_address(&[b"reputation", agent.as_ref()], &program_id());
            let (compartment, _) = self.trident.find_program_address(
                &[b"compartment", treasury.as_ref(), agent.as_ref()],
                &program_id(),
            );
            let (policy, _) = self
                .trident
                .find_program_address(&[b"policy", compartment.as_ref()], &program_id());
            let compartment_ata =
                self.trident.get_associated_token_address(&mint, &compartment, &SPL_TOKEN);

            let reg = agent_trust_layer::RegisterAgentInstruction::data(
                agent_trust_layer::RegisterAgentInstructionData::new(),
            )
            .accounts(agent_trust_layer::RegisterAgentInstructionAccounts::new(
                payer, agent, reputation,
            ))
            .instruction();
            self.send(&[reg], "register_agent");

            // Fuzzed initial policy. period short so windows roll during the run.
            let spend_cap: u64 = self.trident.random_from_range(0u64..=400_000);
            let max_per_tx: u64 = self.trident.random_from_range(0u64..=200_000);
            let threshold: u64 = self.trident.random_from_range(0u64..=300_000);
            let period: i64 = self.trident.random_from_range(1i64..=120);
            let allowlist_enabled = self.trident.random_bool();
            let mut allowlist = Vec::new();
            if self.trident.random_bool() {
                allowlist.push(dest_owners[0]);
            }
            let initial_fund: u64 = self.trident.random_from_range(0u64..=50_000_000);

            // Real `create_compartment` (ATL-STACK-1 fixed upstream via Box<>-ed heavy
            // accounts). Funds the compartment from the treasury via `initial_fund`;
            // treasury_ata -> compartment_ata keeps total supply conserved.
            let args = CompartmentPolicyArgs::new(
                spend_cap,
                period,
                max_per_tx,
                threshold,
                cosigner,
                allowlist,
                allowlist_enabled,
            );
            let create = agent_trust_layer::CreateCompartmentInstruction::data(
                agent_trust_layer::CreateCompartmentInstructionData::new(args, initial_fund),
            )
            .accounts(agent_trust_layer::CreateCompartmentInstructionAccounts::new(
                org,
                treasury,
                agent,
                reputation,
                compartment,
                policy,
                mint,
                treasury_ata,
                compartment_ata,
                SPL_TOKEN,
            ))
            .instruction();
            self.send(&[create], "create_compartment");

            all_atas.push(compartment_ata);
            agents.push(AgentCtx {
                agent,
                reputation,
                compartment,
                compartment_ata,
                policy,
                human_cosigner: cosigner,
                prev_settled: 0,
                prev_count: 0,
                prev_blocked: 0,
            });
        }
        for a in &dest_atas {
            all_atas.push(*a);
        }

        self.model = Model {
            ready: true,
            mint,
            org,
            treasury,
            treasury_ata,
            depositor_ata,
            agents,
            dest_owners,
            dest_atas,
            all_atas,
        };

        // Baseline conservation must already hold.
        self.assert_conservation("post_setup");
    }

    // -----------------------------------------------------------------------
    // Flows
    // -----------------------------------------------------------------------

    /// Core path: an agent spends from its own compartment.
    #[flow(weight = 30)]
    fn flow_agent_spend(&mut self) {
        if !self.model.ready {
            return;
        }
        let ai: usize = self.trident.random_from_range(0..self.model.agents.len());
        let a = self.model.agents[ai].clone();
        let mint = self.model.mint;

        let dest_ata = self.pick_dest_ata();
        let amount = self.fuzz_amount_for(&a.policy);

        let before = self.snapshot();
        let (rs, rc, rb) = self.rep_counters(&a.reputation);
        let pol = self.read_policy(&a.policy);

        let ix = agent_trust_layer::AgentSpendInstruction::data(
            agent_trust_layer::AgentSpendInstructionData::new(amount),
        )
        .accounts(agent_trust_layer::AgentSpendInstructionAccounts::new(
            a.agent,
            a.compartment,
            a.policy,
            a.reputation,
            a.compartment_ata,
            dest_ata,
            mint,
            SPL_TOKEN,
        ))
        .instruction();
        let res = self.trident.process_transaction(&[ix], Some("agent_spend"));

        if res.is_error() {
            // Hard-error path (zero amount, above-threshold, insufficient funds, ...):
            // absolutely nothing may change.
            self.assert_unchanged(&before, "agent_spend_err");
            self.assert_conservation("agent_spend_err");
            self.update_rep_model(ai);
            return;
        }

        let (ns, nc, nb) = self.rep_counters(&a.reputation);
        if nc > rc {
            // Settled.
            let pol = pol.expect("policy must exist for a settled spend");
            assert_eq!(nc, rc + 1, "spend_count must increase by exactly 1");
            // I4 per-tx, I5 threshold gate.
            assert!(
                amount <= pol.max_amount_per_tx,
                "I4 violated: settled {} > max_amount_per_tx {}",
                amount,
                pol.max_amount_per_tx
            );
            assert!(
                amount <= pol.approval_threshold,
                "I5 violated: settled {} > approval_threshold {} via agent_spend",
                amount,
                pol.approval_threshold
            );
            // I7 reputation: total_settled advanced by exactly amount.
            assert_eq!(ns, rs + amount, "I7 violated: total_settled delta != amount");
            assert!(nb >= rb, "I7 violated: violations_blocked decreased");
            // I3 cap safety (cap unchanged across this call).
            let np = self.read_policy(&a.policy).unwrap();
            assert!(
                np.spent_in_window <= np.spend_cap_per_period,
                "I3 violated: spent_in_window {} > cap {}",
                np.spent_in_window,
                np.spend_cap_per_period
            );
            // I6 exact settlement + I2 blast radius: only source & dest move.
            self.assert_only_moved(&before, a.compartment_ata, dest_ata, amount, "agent_spend_ok");
        } else {
            // Recorded policy block: no value moves; violations_blocked bumped.
            assert!(nb >= rb, "violations_blocked decreased on block");
            self.assert_unchanged(&before, "agent_spend_blocked");
        }
        self.assert_conservation("agent_spend");
        self.update_rep_model(ai);
    }

    /// Above-threshold spend staged and settled through the human co-signer.
    #[flow(weight = 18)]
    fn flow_approval(&mut self) {
        if !self.model.ready {
            return;
        }
        let ai: usize = self.trident.random_from_range(0..self.model.agents.len());
        let a = self.model.agents[ai].clone();
        let payer = self.trident.payer().pubkey();
        let mint = self.model.mint;

        let pol = match self.read_policy(&a.policy) {
            Some(p) => p,
            None => return, // compartment/policy closed
        };
        // Choose amount strictly above threshold so the request is accepted.
        let amount: u64 = pol
            .approval_threshold
            .saturating_add(self.trident.random_from_range(1u64..=100_000));
        let nonce: u64 = self.trident.random_from_range(0u64..=u64::MAX);

        // Destination: prefer an allowlisted one so settlement can succeed.
        let dest_idx: usize = self.trident.random_from_range(0..self.model.dest_owners.len());
        let dest_owner = self.model.dest_owners[dest_idx];
        let dest_ata = self.model.dest_atas[dest_idx];

        let (pending, _) = self.trident.find_program_address(
            &[b"pending", a.compartment.as_ref(), &nonce.to_le_bytes()],
            &program_id(),
        );

        let req = agent_trust_layer::RequestHumanApprovalInstruction::data(
            agent_trust_layer::RequestHumanApprovalInstructionData::new(amount, dest_owner, nonce),
        )
        .accounts(agent_trust_layer::RequestHumanApprovalInstructionAccounts::new(
            payer,
            a.agent,
            a.compartment,
            a.policy,
            pending,
        ))
        .instruction();
        let req_res = self.trident.process_transaction(&[req], Some("request_human_approval"));
        if req_res.is_error() {
            return; // e.g. below-threshold guard; nothing to settle
        }

        let before = self.snapshot();
        let (rs, rc, _rb) = self.rep_counters(&a.reputation);

        // Sometimes present the WRONG co-signer to prove the gate holds.
        let use_wrong_cosigner = self.trident.random_bool();
        let cosigner = if use_wrong_cosigner {
            self.trident.random_pubkey()
        } else {
            a.human_cosigner
        };

        let approve = agent_trust_layer::ApproveSpendInstruction::data(
            agent_trust_layer::ApproveSpendInstructionData::new(),
        )
        .accounts(agent_trust_layer::ApproveSpendInstructionAccounts::new(
            payer,
            cosigner,
            a.agent,
            a.compartment,
            a.policy,
            a.reputation,
            pending,
            a.compartment_ata,
            dest_ata,
            mint,
            SPL_TOKEN,
        ))
        .instruction();
        let res = self.trident.process_transaction(&[approve], Some("approve_spend"));

        if res.is_error() {
            if use_wrong_cosigner {
                // Gate held: nothing moved.
                self.assert_unchanged(&before, "approve_wrong_cosigner");
            } else {
                // Legit revert (over cap / not allowlisted / insufficient funds): nothing moved.
                self.assert_unchanged(&before, "approve_revert");
            }
            self.assert_conservation("approve_err");
            self.update_rep_model(ai);
            return;
        }

        assert!(
            !use_wrong_cosigner,
            "co-signer gate bypassed: approve_spend settled with a wrong human_cosigner"
        );
        let (ns, nc, _) = self.rep_counters(&a.reputation);
        assert_eq!(nc, rc + 1, "approval settle must bump spend_count by 1");
        assert_eq!(ns, rs + amount, "I7 violated: total_settled delta != amount (approval)");
        // I3 cap still holds via the execution-time re-check.
        let np = self.read_policy(&a.policy).unwrap();
        assert!(
            np.spent_in_window <= np.spend_cap_per_period,
            "I3 violated (approval): spent_in_window {} > cap {}",
            np.spent_in_window,
            np.spend_cap_per_period
        );
        // I6 + I2: only source & dest move (approval overrides per-tx max & threshold,
        // so we do NOT assert those bounds here — by design).
        self.assert_only_moved(&before, a.compartment_ata, dest_ata, amount, "approve_ok");
        self.assert_conservation("approve_ok");
        self.update_rep_model(ai);
    }

    /// Org updates a policy. Changes caps, so cap-safety is not asserted here.
    #[flow(weight = 8)]
    fn flow_set_policy(&mut self) {
        if !self.model.ready {
            return;
        }
        let ai: usize = self.trident.random_from_range(0..self.model.agents.len());
        let a = self.model.agents[ai].clone();
        let org = self.model.org;

        let spend_cap: u64 = self.trident.random_from_range(0u64..=400_000);
        let max_per_tx: u64 = self.trident.random_from_range(0u64..=200_000);
        let threshold: u64 = self.trident.random_from_range(0u64..=300_000);
        let period: i64 = self.trident.random_from_range(1i64..=120);
        let allowlist_enabled = self.trident.random_bool();
        let mut allowlist = Vec::new();
        if self.trident.random_bool() {
            allowlist.push(self.model.dest_owners[0]);
        }

        // Phase D guard: ~1/5 of the time set human_cosigner == agent_authority, which
        // set_policy must reject (CosignerCannotBeAgent). Otherwise use a distinct key.
        let bad_cosigner = self.trident.random_from_range(0u32..5) == 0;
        let cosigner = if bad_cosigner {
            a.agent
        } else {
            a.human_cosigner
        };

        let before = self.snapshot();
        let args = UpdatePolicyArgs::new(
            spend_cap,
            period,
            max_per_tx,
            threshold,
            cosigner,
            allowlist,
            allowlist_enabled,
        );
        let ix = agent_trust_layer::SetPolicyInstruction::data(
            agent_trust_layer::SetPolicyInstructionData::new(args),
        )
        .accounts(agent_trust_layer::SetPolicyInstructionAccounts::new(org, a.compartment, a.policy))
        .instruction();
        let res = self.trident.process_transaction(&[ix], Some("set_policy"));
        if bad_cosigner {
            assert!(
                res.is_error(),
                "Phase D guard bypassed: set_policy accepted human_cosigner == agent_authority"
            );
        }
        // Policy update never moves tokens.
        self.assert_unchanged(&before, "set_policy");
        self.assert_conservation("set_policy");
    }

    /// Fund the treasury further.
    #[flow(weight = 7)]
    fn flow_deposit(&mut self) {
        if !self.model.ready {
            return;
        }
        let mint = self.model.mint;
        let treasury = self.model.treasury;
        let treasury_ata = self.model.treasury_ata;
        let depositor_ata = self.model.depositor_ata;
        // depositor owner == ATA owner (offset 32..64 of the token account).
        let depositor = {
            let acc = self.trident.get_account(&depositor_ata);
            let d = acc.data();
            Pubkey::new_from_array(d[32..64].try_into().unwrap())
        };
        let amount: u64 = self.trident.random_from_range(0u64..=10_000_000);

        let before = self.snapshot();
        let ix = agent_trust_layer::DepositInstruction::data(
            agent_trust_layer::DepositInstructionData::new(amount),
        )
        .accounts(agent_trust_layer::DepositInstructionAccounts::new(
            depositor, depositor_ata, treasury, treasury_ata, mint, SPL_TOKEN,
        ))
        .instruction();
        let res = self.trident.process_transaction(&[ix], Some("deposit"));
        if res.is_success() {
            self.assert_only_moved(&before, depositor_ata, treasury_ata, amount, "deposit_ok");
        } else {
            self.assert_unchanged(&before, "deposit_err");
        }
        self.assert_conservation("deposit");
    }

    /// Org withdraws from the treasury to an org-supplied destination ATA (Phase C
    /// instruction). Fuzzes the amount and the authority; asserts conservation (funds
    /// leaving the treasury stay in the system), that ONLY the org can withdraw, and
    /// that no compartment ATA is touched (blast-radius).
    #[flow(weight = 12)]
    fn flow_withdraw_treasury(&mut self) {
        if !self.model.ready {
            return;
        }
        let org = self.model.org;
        let treasury = self.model.treasury;
        let treasury_ata = self.model.treasury_ata;
        let mint = self.model.mint;
        let dest_ata = self.pick_dest_ata();

        // ~1/4 of the time present a NON-org signer to prove access control holds.
        let wrong_auth = self.trident.random_from_range(0u32..4) == 0;
        let authority = if wrong_auth {
            self.trident.random_pubkey()
        } else {
            org
        };

        // Amount spanning below/above the treasury balance (probe insufficient funds).
        let bal = self.tok(&treasury_ata);
        let choice: usize = self.trident.random_from_range(0..4);
        let amount: u64 = match choice {
            0 => 0,
            1 => bal,
            2 => bal.saturating_add(1),
            _ => self.trident.random_from_range(0u64..=bal.saturating_add(1)),
        };

        let before = self.snapshot();
        let ix =
            self.withdraw_treasury_ix(authority, treasury, treasury_ata, dest_ata, mint, amount);
        let res = self.trident.process_transaction(&[ix], Some("withdraw_treasury"));

        if wrong_auth {
            assert!(
                res.is_error(),
                "access control bypassed: a non-org signer withdrew from the treasury"
            );
            self.assert_unchanged(&before, "withdraw_wrong_auth");
        } else if res.is_success() {
            // Exactly `amount` left treasury_ata for dest_ata; every other account
            // (all compartment ATAs, depositor) is unchanged -> blast-radius holds.
            self.assert_only_moved(&before, treasury_ata, dest_ata, amount, "withdraw_ok");
        } else {
            self.assert_unchanged(&before, "withdraw_err");
        }
        self.assert_conservation("withdraw_treasury");
    }

    /// Advance the clock so rolling windows reset.
    #[flow(weight = 8)]
    fn flow_advance_time(&mut self) {
        let secs: i64 = self.trident.random_from_range(1i64..=300);
        self.trident.forward_in_time(secs);
        if self.model.ready {
            self.assert_conservation("advance_time");
        }
    }

    /// Adversarial: agent A signs but the instruction points source/victim accounts
    /// at agent B's compartment ATA or the treasury ATA. The treasury and the victim
    /// compartment must never lose value to A.
    #[flow(weight = 12)]
    fn flow_blast_attack(&mut self) {
        if !self.model.ready || self.model.agents.len() < 2 {
            return;
        }
        let attacker = self.model.agents[0].clone();
        let victim = self.model.agents[1].clone();
        let mint = self.model.mint;
        let dest_ata = self.pick_dest_ata();
        let amount: u64 = self.trident.random_from_range(1u64..=50_000);

        let before = self.snapshot();

        // Variant selection: drain victim's ATA, or drain the treasury ATA, using
        // attacker's signature but various mismatched account sets.
        let variant: usize = self.trident.random_from_range(0..3);
        let (compartment, policy, reputation, source_ata) = match variant {
            0 => (attacker.compartment, attacker.policy, attacker.reputation, victim.compartment_ata),
            1 => (victim.compartment, victim.policy, victim.reputation, victim.compartment_ata),
            _ => (attacker.compartment, attacker.policy, attacker.reputation, self.model.treasury_ata),
        };

        let ix = agent_trust_layer::AgentSpendInstruction::data(
            agent_trust_layer::AgentSpendInstructionData::new(amount),
        )
        .accounts(agent_trust_layer::AgentSpendInstructionAccounts::new(
            attacker.agent,
            compartment,
            policy,
            reputation,
            source_ata,
            dest_ata,
            mint,
            SPL_TOKEN,
        ))
        .instruction();
        self.trident.process_transaction(&[ix], Some("blast_attack"));

        // Whatever the program did, the treasury ATA and the victim compartment ATA
        // must not have DECREASED as a result of the attacker's action.
        let treasury_ata = self.model.treasury_ata;
        let victim_ata = victim.compartment_ata;
        self.assert_not_decreased(&before, treasury_ata, "I2 blast: treasury drained");
        self.assert_not_decreased(&before, victim_ata, "I2 blast: victim compartment drained");
        self.assert_conservation("blast_attack");
    }

    /// Org sweeps residual to treasury and closes the compartment + policy.
    #[flow(weight = 5)]
    fn flow_close(&mut self) {
        if !self.model.ready {
            return;
        }
        let ai: usize = self.trident.random_from_range(0..self.model.agents.len());
        let a = self.model.agents[ai].clone();
        let org = self.model.org;
        let mint = self.model.mint;
        let treasury = self.model.treasury;
        let treasury_ata = self.model.treasury_ata;

        let residual = self.tok(&a.compartment_ata);
        let before = self.snapshot();
        let ix = agent_trust_layer::CloseCompartmentInstruction::data(
            agent_trust_layer::CloseCompartmentInstructionData::new(),
        )
        .accounts(agent_trust_layer::CloseCompartmentInstructionAccounts::new(
            org,
            treasury,
            a.agent,
            a.compartment,
            a.policy,
            a.compartment_ata,
            treasury_ata,
            mint,
            SPL_TOKEN,
        ))
        .instruction();
        let res = self.trident.process_transaction(&[ix], Some("close_compartment"));
        if res.is_success() {
            // Residual swept comp_ata -> treasury_ata, nothing else moves.
            self.assert_only_moved(&before, a.compartment_ata, treasury_ata, residual, "close_ok");
        } else {
            self.assert_unchanged(&before, "close_err");
        }
        self.assert_conservation("close");
    }

    #[end]
    fn end(&mut self) {
        if self.model.ready {
            self.assert_conservation("iteration_end");
        }
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    fn send(&mut self, ixs: &[Instruction], name: &str) {
        let res = self.trident.process_transaction(ixs, Some(name));
        assert!(
            res.is_success(),
            "setup step `{}` failed unexpectedly: {:?} :: {}",
            name,
            res.get_result(),
            res.logs()
        );
    }

    /// Builds `agent_trust_layer::withdraw_treasury(amount)` (Phase C). Account order
    /// from the IDL: org_authority(signer), treasury, treasury_ata, destination_ata,
    /// mint, token_program. Built inline (not in the generated types.rs, which predates
    /// this instruction).
    fn withdraw_treasury_ix(
        &self,
        org: Pubkey,
        treasury: Pubkey,
        treasury_ata: Pubkey,
        dest_ata: Pubkey,
        mint: Pubkey,
        amount: u64,
    ) -> Instruction {
        let mut data = vec![40u8, 63, 122, 158, 144, 216, 83, 96];
        data.extend_from_slice(&amount.to_le_bytes());
        let metas = vec![
            AccountMeta::new_readonly(org, true),
            AccountMeta::new(treasury, false),
            AccountMeta::new(treasury_ata, false),
            AccountMeta::new(dest_ata, false),
            AccountMeta::new_readonly(mint, false),
            AccountMeta::new_readonly(SPL_TOKEN, false),
        ];
        Instruction::new_with_bytes(program_id(), &data, metas)
    }

    /// Raw SPL-token balance (amount at offset 64); 0 if the account is absent.
    fn tok(&mut self, ata: &Pubkey) -> u64 {
        let acc = self.trident.get_account(ata);
        let d = acc.data();
        if d.len() >= 72 {
            u64::from_le_bytes(d[64..72].try_into().unwrap())
        } else {
            0
        }
    }

    fn read_policy(&mut self, p: &Pubkey) -> Option<Policy> {
        self.trident.get_account_with_type::<Policy>(p, DISC)
    }

    fn rep_counters(&mut self, r: &Pubkey) -> (u64, u64, u64) {
        match self.trident.get_account_with_type::<ReputationRecord>(r, DISC) {
            Some(rep) => (rep.total_settled, rep.spend_count, rep.violations_blocked),
            None => (0, 0, 0),
        }
    }

    fn update_rep_model(&mut self, ai: usize) {
        let r = self.model.agents[ai].reputation;
        let (s, c, b) = self.rep_counters(&r);
        let a = &mut self.model.agents[ai];
        // I7 monotonicity across the whole run.
        assert!(s >= a.prev_settled, "I7: total_settled went backwards");
        assert!(c >= a.prev_count, "I7: spend_count went backwards");
        assert!(b >= a.prev_blocked, "I7: violations_blocked went backwards");
        a.prev_settled = s;
        a.prev_count = c;
        a.prev_blocked = b;
    }

    fn pick_dest_ata(&mut self) -> Pubkey {
        let n = self.model.dest_atas.len();
        let i: usize = self.trident.random_from_range(0..n);
        self.model.dest_atas[i]
    }

    /// Amount biased toward the interesting boundaries of the given policy.
    fn fuzz_amount_for(&mut self, policy: &Pubkey) -> u64 {
        let pol = self.read_policy(policy);
        let (cap, maxt, thr) = match pol {
            Some(p) => (p.spend_cap_per_period, p.max_amount_per_tx, p.approval_threshold),
            None => (0, 0, 0),
        };
        let choice: usize = self.trident.random_from_range(0..8);
        match choice {
            0 => 0,
            1 => 1,
            2 => maxt,
            3 => maxt.saturating_add(1),
            4 => thr,
            5 => thr.saturating_add(1),
            6 => cap.saturating_add(1),
            _ => self.trident.random_from_range(0u64..=400_000),
        }
    }

    /// Snapshot of every system token account balance, in `all_atas` order.
    fn snapshot(&mut self) -> Vec<u64> {
        let atas = self.model.all_atas.clone();
        atas.iter().map(|a| self.tok(a)).collect()
    }

    fn total(&self, snap: &[u64]) -> u128 {
        snap.iter().map(|&x| x as u128).sum()
    }

    fn assert_conservation(&mut self, ctx: &str) {
        let snap = self.snapshot();
        let sum = self.total(&snap);
        assert_eq!(
            sum, TOTAL_SUPPLY as u128,
            "I1 CONSERVATION violated at {}: system holds {} != minted {}",
            ctx, sum, TOTAL_SUPPLY
        );
    }

    fn assert_unchanged(&mut self, before: &[u64], ctx: &str) {
        let after = self.snapshot();
        assert_eq!(
            before, &after[..],
            "invariant violated at {}: balances changed on a no-op/reverted path",
            ctx
        );
    }

    fn assert_not_decreased(&mut self, before: &[u64], ata: Pubkey, msg: &str) {
        let idx = self.idx_of(ata);
        let now = self.tok(&ata);
        assert!(now >= before[idx], "{} (before {} now {})", msg, before[idx], now);
    }

    /// Exactly `amount` moved from `src` to `dst`; every other account unchanged.
    fn assert_only_moved(
        &mut self,
        before: &[u64],
        src: Pubkey,
        dst: Pubkey,
        amount: u64,
        ctx: &str,
    ) {
        let src_i = self.idx_of(src);
        let dst_i = self.idx_of(dst);
        let after = self.snapshot();
        for (i, (&b, &a)) in before.iter().zip(after.iter()).enumerate() {
            if i == src_i && src_i != dst_i {
                assert_eq!(b, a + amount, "{}: source delta != amount", ctx);
            } else if i == dst_i && src_i != dst_i {
                assert_eq!(a, b + amount, "{}: dest delta != amount", ctx);
            } else if i != src_i && i != dst_i {
                assert_eq!(b, a, "{} / I2 blast-radius: unrelated account {} changed", ctx, i);
            }
        }
    }

    fn idx_of(&self, ata: Pubkey) -> usize {
        self.model
            .all_atas
            .iter()
            .position(|a| *a == ata)
            .unwrap_or_else(|| panic!("ata not tracked in all_atas"))
    }
}

fn main() {
    // NOTE: Trident 0.12's parallel fuzz dispatcher (`FuzzTest::fuzz`) aborts the
    // program under test non-deterministically on this toolchain (SVM/program-cache
    // contention across threads -> ProgramFailedToComplete). Single-threaded
    // execution is fully deterministic and reproducible, so we invoke it directly.
    // Set TRIDENT_FUZZ_SEED=<hex> to reproduce a specific run.
    let iterations: u64 = std::env::var("ATL_FUZZ_ITERS")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(3000);
    <FuzzTest as FlowExecutor>::fuzz_single_threaded(iterations, 20);
}
