//! Shared LiteSVM test harness for the agent_trust_layer program.
//!
//! Token setup is done by writing raw SPL Token account/mint byte layouts via
//! `svm.set_account` (version-independent), while program instructions are built
//! with Anchor's generated `accounts::*` (ToAccountMetas) + `instruction::*`
//! (InstructionData). The program's own ATA `init` paths run through the real
//! SPL Token + ATA programs that LiteSVM loads by default.

#![allow(dead_code)]

use anchor_lang::{AccountDeserialize, AccountSerialize, InstructionData, ToAccountMetas};
use litesvm::LiteSVM;
use solana_account::Account;
use solana_clock::Clock;
use solana_instruction::Instruction;
use solana_keypair::Keypair;
use solana_pubkey::Pubkey;
use solana_signer::Signer;
use solana_transaction::Transaction;

use agent_trust_layer::state::{
    AgentCompartment, Campaign, CosignerListing, CouponClip, PendingSpend, Policy, ProtocolConfig,
    ReputationRecord, Treasury,
};

// ---------------------------------------------------------------------------
// Well-known program ids (as solana-pubkey 3.x, hardcoded to dodge spl-token's
// older solana-pubkey re-export).
// ---------------------------------------------------------------------------

pub const TOKEN_PROGRAM_ID: Pubkey =
    Pubkey::from_str_const("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
pub const ATA_PROGRAM_ID: Pubkey =
    Pubkey::from_str_const("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
pub const SYSTEM_PROGRAM_ID: Pubkey = Pubkey::from_str_const("11111111111111111111111111111111");

pub fn program_id() -> Pubkey {
    // Canonical program id (rotated by the team from the old 5tpT8… which is now
    // preserved as keys/OLD-program-keypair.backup.json).
    Pubkey::from_str_const("3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi")
}

pub const USDC_DECIMALS: u8 = 6;
pub const ONE_USDC: u64 = 1_000_000;

// ---------------------------------------------------------------------------
// Harness setup
// ---------------------------------------------------------------------------

/// Fresh LiteSVM with the built program `.so` loaded. LiteSVM's default builtins
/// already include the SPL Token and Associated Token Account programs.
pub fn new_svm() -> LiteSVM {
    let mut svm = LiteSVM::new();
    let bytes: &[u8] = include_bytes!(concat!(
        env!("CARGO_TARGET_TMPDIR"),
        "/../deploy/agent_trust_layer.so"
    ));
    let _ = svm.add_program(program_id(), bytes);
    // Start from a realistic wall-clock so `first_seen`/`window_start` are > 0.
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp = 1_700_000_000;
    svm.set_sysvar::<Clock>(&clock);
    svm
}

pub fn funded_keypair(svm: &mut LiteSVM) -> Keypair {
    let kp = Keypair::new();
    svm.airdrop(&kp.pubkey(), 100 * 1_000_000_000).unwrap();
    kp
}

/// Send a single-instruction transaction signed by `signers`, paid by the first.
#[allow(clippy::result_large_err)] // test helper: litesvm's own large error types
pub fn send(
    svm: &mut LiteSVM,
    ix: Instruction,
    payer: &Keypair,
    extra_signers: &[&Keypair],
) -> Result<litesvm::types::TransactionMetadata, litesvm::types::FailedTransactionMetadata> {
    // Advance the blockhash so back-to-back identical instructions (e.g. two
    // blocked spends with the same amount/accounts) don't collide on signature.
    svm.expire_blockhash();
    let mut signers: Vec<&Keypair> = vec![payer];
    signers.extend_from_slice(extra_signers);
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&payer.pubkey()),
        &signers,
        svm.latest_blockhash(),
    );
    svm.send_transaction(tx)
}

/// Anchor custom error code for the Nth `AtlError` variant (0-based): 6000 + n.
pub const fn atl_err(n: u32) -> u32 {
    6000 + n
}
pub const ERR_INVALID_AMOUNT: u32 = atl_err(1);
pub const ERR_UNAUTHORIZED: u32 = atl_err(8);
pub const ERR_SPEND_CAP_EXCEEDED: u32 = atl_err(10);
pub const ERR_NOT_ALLOWLISTED: u32 = atl_err(11);
pub const ERR_COSIGNER_CANNOT_BE_AGENT: u32 = atl_err(12);
pub const ERR_STALE_PENDING: u32 = atl_err(13);
pub const ERR_INVALID_BPS: u32 = atl_err(14);
pub const ERR_CAMPAIGN_INACTIVE: u32 = atl_err(15);
pub const ERR_CAMPAIGN_EXPIRED: u32 = atl_err(16);
pub const ERR_TOO_MANY_SPONSORED: u32 = atl_err(17);
pub const ERR_NOT_SPONSORED: u32 = atl_err(18);
pub const ERR_CLIP_MISMATCH: u32 = atl_err(19);
pub const ERR_LISTING_MISMATCH: u32 = atl_err(20);

/// Assert a transaction failed with a specific Anchor custom error code.
pub fn expect_err_custom(
    res: Result<litesvm::types::TransactionMetadata, litesvm::types::FailedTransactionMetadata>,
    code: u32,
) {
    match res {
        Ok(_) => panic!("expected failure with Custom({code}), but tx succeeded"),
        Err(f) => {
            let s = format!("{:?}", f.err);
            assert!(
                s.contains(&format!("Custom({code})")),
                "expected Custom({code}), got: {s}"
            );
        }
    }
}

/// Send and return the compute units consumed (single-instruction tx => this is
/// the per-instruction CU cost).
pub fn send_cu(svm: &mut LiteSVM, ix: Instruction, payer: &Keypair, extra: &[&Keypair]) -> u64 {
    send(svm, ix, payer, extra)
        .expect("instruction should succeed for CU measurement")
        .compute_units_consumed
}

// ---------------------------------------------------------------------------
// PDA derivations
// ---------------------------------------------------------------------------

pub fn treasury_pda(org: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"treasury", org.as_ref()], &program_id())
}

pub fn compartment_pda(treasury: &Pubkey, agent: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[b"compartment", treasury.as_ref(), agent.as_ref()],
        &program_id(),
    )
}

pub fn policy_pda(compartment: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"policy", compartment.as_ref()], &program_id())
}

pub fn reputation_pda(agent: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"reputation", agent.as_ref()], &program_id())
}

pub fn pending_pda(compartment: &Pubkey, nonce: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[b"pending", compartment.as_ref(), &nonce.to_le_bytes()],
        &program_id(),
    )
}

pub fn protocol_pda() -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"protocol"], &program_id())
}

pub fn campaign_pda(sponsor: &Pubkey, campaign_id: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[b"campaign", sponsor.as_ref(), &campaign_id.to_le_bytes()],
        &program_id(),
    )
}

pub fn clip_pda(campaign: &Pubkey, compartment: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[b"clip", campaign.as_ref(), compartment.as_ref()],
        &program_id(),
    )
}

pub fn cosigner_pda(authority: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"cosigner", authority.as_ref()], &program_id())
}

/// Pack a &str into the campaign's fixed `[u8; 32]` name (utf8, zero-padded).
pub fn campaign_name(s: &str) -> [u8; 32] {
    let mut out = [0u8; 32];
    let bytes = s.as_bytes();
    out[..bytes.len()].copy_from_slice(bytes);
    out
}

pub fn ata(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), TOKEN_PROGRAM_ID.as_ref(), mint.as_ref()],
        &ATA_PROGRAM_ID,
    )
    .0
}

// ---------------------------------------------------------------------------
// Raw SPL Token byte-layout builders (no spl-token host types needed)
// ---------------------------------------------------------------------------

const MINT_LEN: usize = 82;
const TOKEN_ACCOUNT_LEN: usize = 165;

/// Create an initialized SPL mint at a fresh address with the given decimals and
/// mint authority. Returns the mint pubkey.
pub fn create_mint(svm: &mut LiteSVM, decimals: u8, mint_authority: &Pubkey) -> Pubkey {
    let mint = Keypair::new().pubkey();
    let mut data = vec![0u8; MINT_LEN];
    // mint_authority: COption<Pubkey> (Some)
    data[0..4].copy_from_slice(&1u32.to_le_bytes());
    data[4..36].copy_from_slice(mint_authority.as_ref());
    // supply: u64 (arbitrary large so mint_to accounting is irrelevant)
    data[36..44].copy_from_slice(&u64::MAX.to_le_bytes());
    // decimals
    data[44] = decimals;
    // is_initialized
    data[45] = 1;
    // freeze_authority: COption<Pubkey> (None)
    data[46..50].copy_from_slice(&0u32.to_le_bytes());

    let account = Account {
        lamports: 1_000_000_000,
        data,
        owner: TOKEN_PROGRAM_ID,
        executable: false,
        rent_epoch: 0,
    };
    svm.set_account(mint, account).unwrap();
    mint
}

/// Create an initialized SPL token account at the canonical ATA address for
/// `owner`/`mint`, holding `amount`. Returns the ATA address.
pub fn create_token_account(
    svm: &mut LiteSVM,
    owner: &Pubkey,
    mint: &Pubkey,
    amount: u64,
) -> Pubkey {
    let addr = ata(owner, mint);
    let mut data = vec![0u8; TOKEN_ACCOUNT_LEN];
    data[0..32].copy_from_slice(mint.as_ref());
    data[32..64].copy_from_slice(owner.as_ref());
    data[64..72].copy_from_slice(&amount.to_le_bytes());
    // delegate: COption<Pubkey> None (bytes 72..108 zeroed)
    // state: u8 at offset 108, 1 = Initialized
    data[108] = 1;
    // is_native COption None (109..121), delegated_amount (121..129),
    // close_authority COption None (129..165) all zero.

    let account = Account {
        lamports: 1_000_000_000,
        data,
        owner: TOKEN_PROGRAM_ID,
        executable: false,
        rent_epoch: 0,
    };
    svm.set_account(addr, account).unwrap();
    addr
}

/// Read the `amount` field of an SPL token account. Returns 0 if the account is
/// absent (e.g. after a close).
pub fn token_balance(svm: &LiteSVM, token_account: &Pubkey) -> u64 {
    match svm.get_account(token_account) {
        Some(acc) if acc.data.len() >= 72 => {
            let mut buf = [0u8; 8];
            buf.copy_from_slice(&acc.data[64..72]);
            u64::from_le_bytes(buf)
        }
        _ => 0,
    }
}

// ---------------------------------------------------------------------------
// Clock helpers
// ---------------------------------------------------------------------------

pub fn get_clock(svm: &LiteSVM) -> Clock {
    svm.get_sysvar::<Clock>()
}

/// Advance the on-chain clock by `secs` seconds (also bumps slot/epoch minimally).
pub fn warp_seconds(svm: &mut LiteSVM, secs: i64) {
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp += secs;
    clock.slot += 1;
    svm.set_sysvar::<Clock>(&clock);
}

// ---------------------------------------------------------------------------
// Anchor account-data decoders (skip 8-byte discriminator, borsh deserialize)
// ---------------------------------------------------------------------------

pub fn fetch_treasury(svm: &LiteSVM, key: &Pubkey) -> Treasury {
    let acc = svm.get_account(key).expect("treasury missing");
    Treasury::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

pub fn fetch_compartment(svm: &LiteSVM, key: &Pubkey) -> AgentCompartment {
    let acc = svm.get_account(key).expect("compartment missing");
    AgentCompartment::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

pub fn fetch_policy(svm: &LiteSVM, key: &Pubkey) -> Policy {
    let acc = svm.get_account(key).expect("policy missing");
    Policy::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

pub fn fetch_reputation(svm: &LiteSVM, key: &Pubkey) -> ReputationRecord {
    let acc = svm.get_account(key).expect("reputation missing");
    ReputationRecord::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

pub fn fetch_pending(svm: &LiteSVM, key: &Pubkey) -> PendingSpend {
    let acc = svm.get_account(key).expect("pending missing");
    PendingSpend::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

pub fn fetch_protocol(svm: &LiteSVM, key: &Pubkey) -> ProtocolConfig {
    let data = svm.get_account(key).expect("protocol config exists").data;
    ProtocolConfig::try_deserialize(&mut data.as_slice()).expect("valid protocol config")
}

pub fn fetch_campaign(svm: &LiteSVM, key: &Pubkey) -> Campaign {
    let data = svm.get_account(key).expect("campaign exists").data;
    Campaign::try_deserialize(&mut data.as_slice()).expect("valid campaign")
}

pub fn fetch_clip(svm: &LiteSVM, key: &Pubkey) -> CouponClip {
    let data = svm.get_account(key).expect("clip exists").data;
    CouponClip::try_deserialize(&mut data.as_slice()).expect("valid clip")
}

pub fn fetch_listing(svm: &LiteSVM, key: &Pubkey) -> CosignerListing {
    let data = svm.get_account(key).expect("listing exists").data;
    CosignerListing::try_deserialize(&mut data.as_slice()).expect("valid listing")
}

pub fn account_exists(svm: &LiteSVM, key: &Pubkey) -> bool {
    match svm.get_account(key) {
        Some(acc) => !acc.data.is_empty() && acc.lamports > 0,
        None => false,
    }
}

// ---------------------------------------------------------------------------
// Instruction builders (Anchor generated accounts + data)
// ---------------------------------------------------------------------------

pub fn ix_initialize_treasury(org: &Pubkey, mint: &Pubkey) -> Instruction {
    let (treasury, _) = treasury_pda(org);
    let treasury_ata = ata(&treasury, mint);
    let accounts = agent_trust_layer::accounts::InitializeTreasury {
        org_authority: *org,
        treasury,
        mint: *mint,
        treasury_ata,
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ATA_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::InitializeTreasury {}.data(),
    }
}

pub fn ix_deposit(
    depositor: &Pubkey,
    depositor_ata: &Pubkey,
    treasury: &Pubkey,
    mint: &Pubkey,
    amount: u64,
) -> Instruction {
    let treasury_ata = ata(treasury, mint);
    let accounts = agent_trust_layer::accounts::Deposit {
        depositor: *depositor,
        depositor_ata: *depositor_ata,
        treasury: *treasury,
        treasury_ata,
        mint: *mint,
        token_program: TOKEN_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::Deposit { amount }.data(),
    }
}

/// Non-custodial treasury exit. `treasury_seed_authority` is whose treasury PDA
/// is targeted (normally the org signer); passing a different key exercises the
/// seeds/has_one guard.
pub fn ix_withdraw_treasury(
    org_authority: &Pubkey,
    treasury_seed_authority: &Pubkey,
    destination_ata: &Pubkey,
    mint: &Pubkey,
    amount: u64,
) -> Instruction {
    let (treasury, _) = treasury_pda(treasury_seed_authority);
    let treasury_ata = ata(&treasury, mint);
    let accounts = agent_trust_layer::accounts::WithdrawTreasury {
        org_authority: *org_authority,
        treasury,
        treasury_ata,
        destination_ata: *destination_ata,
        mint: *mint,
        token_program: TOKEN_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::WithdrawTreasury { amount }.data(),
    }
}

pub fn ix_register_agent(payer: &Pubkey, agent: &Pubkey) -> Instruction {
    let (reputation, _) = reputation_pda(agent);
    let accounts = agent_trust_layer::accounts::RegisterAgent {
        payer: *payer,
        agent_authority: *agent,
        reputation,
        system_program: SYSTEM_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::RegisterAgent {}.data(),
    }
}

#[allow(clippy::too_many_arguments)]
pub fn ix_create_compartment(
    org: &Pubkey,
    treasury: &Pubkey,
    agent: &Pubkey,
    mint: &Pubkey,
    params: agent_trust_layer::instructions::CompartmentPolicyArgs,
    initial_fund: u64,
) -> Instruction {
    let (reputation, _) = reputation_pda(agent);
    let (compartment, _) = compartment_pda(treasury, agent);
    let (policy, _) = policy_pda(&compartment);
    let treasury_ata = ata(treasury, mint);
    let compartment_ata = ata(&compartment, mint);
    let accounts = agent_trust_layer::accounts::CreateCompartment {
        org_authority: *org,
        treasury: *treasury,
        agent_authority: *agent,
        reputation,
        compartment,
        policy,
        mint: *mint,
        treasury_ata,
        compartment_ata,
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ATA_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::CreateCompartment {
            params,
            initial_fund,
        }
        .data(),
    }
}

pub fn ix_set_policy(
    org: &Pubkey,
    compartment: &Pubkey,
    params: agent_trust_layer::instructions::UpdatePolicyArgs,
) -> Instruction {
    let (policy, _) = policy_pda(compartment);
    let accounts = agent_trust_layer::accounts::SetPolicy {
        org_authority: *org,
        compartment: *compartment,
        policy,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::SetPolicy { params }.data(),
    }
}

pub fn ix_agent_spend(
    agent: &Pubkey,
    compartment: &Pubkey,
    mint: &Pubkey,
    destination_ata: &Pubkey,
    amount: u64,
) -> Instruction {
    let (policy, _) = policy_pda(compartment);
    let (reputation, _) = reputation_pda(agent);
    let compartment_ata = ata(compartment, mint);
    let accounts = agent_trust_layer::accounts::AgentSpend {
        agent_authority: *agent,
        compartment: *compartment,
        policy,
        reputation,
        compartment_ata,
        destination_ata: *destination_ata,
        mint: *mint,
        token_program: TOKEN_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::AgentSpend { amount }.data(),
    }
}

pub fn ix_request_human_approval(
    payer: &Pubkey,
    agent: &Pubkey,
    compartment: &Pubkey,
    nonce: u64,
    amount: u64,
    destination_owner: Pubkey,
) -> Instruction {
    let (policy, _) = policy_pda(compartment);
    let (pending, _) = pending_pda(compartment, nonce);
    let accounts = agent_trust_layer::accounts::RequestHumanApproval {
        payer: *payer,
        agent_authority: *agent,
        compartment: *compartment,
        policy,
        pending,
        system_program: SYSTEM_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::RequestHumanApproval {
            amount,
            destination_owner,
            nonce,
        }
        .data(),
    }
}

#[allow(clippy::too_many_arguments)]
pub fn ix_approve_spend(
    rent_destination: &Pubkey,
    human_cosigner: &Pubkey,
    agent: &Pubkey,
    compartment: &Pubkey,
    nonce: u64,
    mint: &Pubkey,
    destination_ata: &Pubkey,
) -> Instruction {
    let (policy, _) = policy_pda(compartment);
    let (reputation, _) = reputation_pda(agent);
    let (pending, _) = pending_pda(compartment, nonce);
    let compartment_ata = ata(compartment, mint);
    let accounts = agent_trust_layer::accounts::ApproveSpend {
        rent_destination: *rent_destination,
        human_cosigner: *human_cosigner,
        agent_authority: *agent,
        compartment: *compartment,
        policy,
        reputation,
        pending,
        compartment_ata,
        destination_ata: *destination_ata,
        mint: *mint,
        token_program: TOKEN_PROGRAM_ID,
        listing: None,
        cosigner_fee_ata: None,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::ApproveSpend {}.data(),
    }
}

/// `approve_spend` with the optional co-signer marketplace accounts attached.
#[allow(clippy::too_many_arguments)]
pub fn ix_approve_spend_with_listing(
    rent_destination: &Pubkey,
    human_cosigner: &Pubkey,
    agent: &Pubkey,
    compartment: &Pubkey,
    nonce: u64,
    mint: &Pubkey,
    destination_ata: &Pubkey,
    listing_authority: &Pubkey,
    cosigner_fee_ata: &Pubkey,
) -> Instruction {
    let (policy, _) = policy_pda(compartment);
    let (reputation, _) = reputation_pda(agent);
    let (pending, _) = pending_pda(compartment, nonce);
    let (listing, _) = cosigner_pda(listing_authority);
    let compartment_ata = ata(compartment, mint);
    let accounts = agent_trust_layer::accounts::ApproveSpend {
        rent_destination: *rent_destination,
        human_cosigner: *human_cosigner,
        agent_authority: *agent,
        compartment: *compartment,
        policy,
        reputation,
        pending,
        compartment_ata,
        destination_ata: *destination_ata,
        mint: *mint,
        token_program: TOKEN_PROGRAM_ID,
        listing: Some(listing),
        cosigner_fee_ata: Some(*cosigner_fee_ata),
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::ApproveSpend {}.data(),
    }
}

pub fn ix_close_compartment(
    org: &Pubkey,
    treasury: &Pubkey,
    agent: &Pubkey,
    mint: &Pubkey,
) -> Instruction {
    let (compartment, _) = compartment_pda(treasury, agent);
    let (policy, _) = policy_pda(&compartment);
    let compartment_ata = ata(&compartment, mint);
    let treasury_ata = ata(treasury, mint);
    let accounts = agent_trust_layer::accounts::CloseCompartment {
        org_authority: *org,
        treasury: *treasury,
        agent_authority: *agent,
        compartment,
        policy,
        compartment_ata,
        treasury_ata,
        mint: *mint,
        token_program: TOKEN_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::CloseCompartment {}.data(),
    }
}

/// Install the ProtocolConfig singleton directly (LiteSVM `set_account`).
/// `initialize_protocol` is gated to the real deployer key, which tests cannot
/// sign for — this writes the exact account that instruction would produce so
/// campaign flows (and `update_protocol_config`, gated on `config.admin`) are
/// fully testable. The negative admin-gate case is tested via the real ix.
pub fn install_protocol_config(
    svm: &mut LiteSVM,
    admin: &Pubkey,
    fee_bps: u16,
    fee_destination: &Pubkey,
) -> Pubkey {
    let (protocol_config, bump) = protocol_pda();
    let config = ProtocolConfig {
        admin: *admin,
        fee_destination: *fee_destination,
        fee_bps,
        bump,
        _reserved: [0u8; 32],
    };
    let mut data = Vec::new();
    config.try_serialize(&mut data).unwrap();
    svm.set_account(
        protocol_config,
        Account {
            lamports: 10_000_000,
            data,
            owner: program_id(),
            executable: false,
            rent_epoch: 0,
        },
    )
    .unwrap();
    protocol_config
}

// ---------------------------------------------------------------------------
// Campaign / clip / protocol / cosigner instruction builders
// ---------------------------------------------------------------------------

pub fn ix_initialize_protocol(
    admin: &Pubkey,
    fee_bps: u16,
    fee_destination: Pubkey,
) -> Instruction {
    let (protocol_config, _) = protocol_pda();
    let accounts = agent_trust_layer::accounts::InitializeProtocol {
        admin: *admin,
        protocol_config,
        system_program: SYSTEM_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::InitializeProtocol {
            fee_bps,
            fee_destination,
        }
        .data(),
    }
}

pub fn ix_update_protocol_config(
    admin: &Pubkey,
    fee_bps: u16,
    fee_destination: Pubkey,
) -> Instruction {
    let (protocol_config, _) = protocol_pda();
    let accounts = agent_trust_layer::accounts::UpdateProtocolConfig {
        admin: *admin,
        protocol_config,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::UpdateProtocolConfig {
            fee_bps,
            fee_destination,
        }
        .data(),
    }
}

#[allow(clippy::too_many_arguments)]
pub fn ix_create_campaign(
    sponsor: &Pubkey,
    mint: &Pubkey,
    campaign_id: u64,
    name: [u8; 32],
    rebate_bps: u16,
    max_rebate_per_compartment: u64,
    end_time: i64,
    sponsored_destinations: Vec<Pubkey>,
) -> Instruction {
    let (protocol_config, _) = protocol_pda();
    let (campaign, _) = campaign_pda(sponsor, campaign_id);
    let campaign_vault = ata(&campaign, mint);
    let accounts = agent_trust_layer::accounts::CreateCampaign {
        sponsor: *sponsor,
        protocol_config,
        campaign,
        mint: *mint,
        campaign_vault,
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ATA_PROGRAM_ID,
        system_program: SYSTEM_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::CreateCampaign {
            campaign_id,
            name,
            rebate_bps,
            max_rebate_per_compartment,
            end_time,
            sponsored_destinations,
        }
        .data(),
    }
}

pub fn ix_fund_campaign(
    funder: &Pubkey,
    funder_ata: &Pubkey,
    campaign: &Pubkey,
    mint: &Pubkey,
    protocol_fee_ata: &Pubkey,
    amount: u64,
) -> Instruction {
    let (protocol_config, _) = protocol_pda();
    let campaign_vault = ata(campaign, mint);
    let accounts = agent_trust_layer::accounts::FundCampaign {
        funder: *funder,
        funder_ata: *funder_ata,
        campaign: *campaign,
        campaign_vault,
        protocol_config,
        protocol_fee_ata: *protocol_fee_ata,
        mint: *mint,
        token_program: TOKEN_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::FundCampaign { amount }.data(),
    }
}

pub fn ix_set_campaign_status(sponsor: &Pubkey, campaign: &Pubkey, status: u8) -> Instruction {
    let accounts = agent_trust_layer::accounts::SetCampaignStatus {
        sponsor: *sponsor,
        campaign: *campaign,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::SetCampaignStatus { status }.data(),
    }
}

pub fn ix_close_campaign(
    sponsor: &Pubkey,
    campaign: &Pubkey,
    mint: &Pubkey,
    sponsor_ata: &Pubkey,
) -> Instruction {
    let campaign_vault = ata(campaign, mint);
    let accounts = agent_trust_layer::accounts::CloseCampaign {
        sponsor: *sponsor,
        campaign: *campaign,
        campaign_vault,
        sponsor_ata: *sponsor_ata,
        mint: *mint,
        token_program: TOKEN_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::CloseCampaign {}.data(),
    }
}

pub fn ix_clip_coupon(org: &Pubkey, compartment: &Pubkey, campaign: &Pubkey) -> Instruction {
    let (policy, _) = policy_pda(compartment);
    let (clip, _) = clip_pda(campaign, compartment);
    let accounts = agent_trust_layer::accounts::ClipCoupon {
        org_authority: *org,
        compartment: *compartment,
        policy,
        campaign: *campaign,
        clip,
        system_program: SYSTEM_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::ClipCoupon {}.data(),
    }
}

pub fn ix_unclip_coupon(org: &Pubkey, compartment: &Pubkey, campaign: &Pubkey) -> Instruction {
    let (policy, _) = policy_pda(compartment);
    let (clip, _) = clip_pda(campaign, compartment);
    let accounts = agent_trust_layer::accounts::UnclipCoupon {
        org_authority: *org,
        compartment: *compartment,
        policy,
        campaign: *campaign,
        clip,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::UnclipCoupon {}.data(),
    }
}

pub fn ix_agent_spend_sponsored(
    agent: &Pubkey,
    compartment: &Pubkey,
    campaign: &Pubkey,
    mint: &Pubkey,
    destination_ata: &Pubkey,
    amount: u64,
) -> Instruction {
    let (policy, _) = policy_pda(compartment);
    let (reputation, _) = reputation_pda(agent);
    let (clip, _) = clip_pda(campaign, compartment);
    let compartment_ata = ata(compartment, mint);
    let campaign_vault = ata(campaign, mint);
    let accounts = agent_trust_layer::accounts::AgentSpendSponsored {
        agent_authority: *agent,
        compartment: *compartment,
        policy,
        reputation,
        campaign: *campaign,
        clip,
        compartment_ata,
        destination_ata: *destination_ata,
        campaign_vault,
        mint: *mint,
        token_program: TOKEN_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::AgentSpendSponsored { amount }.data(),
    }
}

pub fn ix_register_cosigner(authority: &Pubkey, fee_per_approval: u64) -> Instruction {
    let (listing, _) = cosigner_pda(authority);
    let accounts = agent_trust_layer::accounts::RegisterCosigner {
        authority: *authority,
        listing,
        system_program: SYSTEM_PROGRAM_ID,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::RegisterCosigner { fee_per_approval }.data(),
    }
}

pub fn ix_update_cosigner_listing(
    authority: &Pubkey,
    fee_per_approval: u64,
    active: bool,
) -> Instruction {
    let (listing, _) = cosigner_pda(authority);
    let accounts = agent_trust_layer::accounts::UpdateCosignerListing {
        authority: *authority,
        listing,
    };
    Instruction {
        program_id: program_id(),
        accounts: accounts.to_account_metas(None),
        data: agent_trust_layer::instruction::UpdateCosignerListing {
            fee_per_approval,
            active,
        }
        .data(),
    }
}

// ---------------------------------------------------------------------------
// High-level scenario builder: treasury + funded compartment ready to spend.
// ---------------------------------------------------------------------------

pub struct Scenario {
    pub svm: LiteSVM,
    pub org: Keypair,
    pub mint: Pubkey,
    pub treasury: Pubkey,
    pub treasury_ata: Pubkey,
    pub agent: Keypair,
    pub compartment: Pubkey,
    pub compartment_ata: Pubkey,
    pub policy: Pubkey,
    pub reputation: Pubkey,
}

pub struct PolicyConfig {
    pub spend_cap_per_period: u64,
    pub period_duration: i64,
    pub max_amount_per_tx: u64,
    pub approval_threshold: u64,
    pub human_cosigner: Pubkey,
    pub allowlist: Vec<Pubkey>,
    pub allowlist_enabled: bool,
    pub initial_fund: u64,
    pub treasury_deposit: u64,
}

impl PolicyConfig {
    /// Permissive defaults: everything passes, no allowlist, high threshold.
    pub fn permissive(human_cosigner: Pubkey) -> Self {
        Self {
            spend_cap_per_period: 1_000 * ONE_USDC,
            period_duration: 86_400,
            max_amount_per_tx: 1_000 * ONE_USDC,
            approval_threshold: 1_000 * ONE_USDC,
            human_cosigner,
            allowlist: vec![],
            allowlist_enabled: false,
            initial_fund: 500 * ONE_USDC,
            treasury_deposit: 1_000 * ONE_USDC,
        }
    }
}

/// Build a treasury funded with USDC, a registered agent, and one funded
/// compartment governed by `cfg`.
pub fn setup_scenario(cfg: PolicyConfig) -> Scenario {
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let agent = funded_keypair(&mut svm);

    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, _) = treasury_pda(&org.pubkey());
    let treasury_ata = ata(&treasury, &mint);

    // 1. init treasury (creates treasury + treasury_ata)
    send(
        &mut svm,
        ix_initialize_treasury(&org.pubkey(), &mint),
        &org,
        &[],
    )
    .unwrap();

    // 2. fund treasury via deposit from a depositor ATA
    let depositor_ata = create_token_account(&mut svm, &org.pubkey(), &mint, cfg.treasury_deposit);
    send(
        &mut svm,
        ix_deposit(
            &org.pubkey(),
            &depositor_ata,
            &treasury,
            &mint,
            cfg.treasury_deposit,
        ),
        &org,
        &[],
    )
    .unwrap();

    // 3. register agent (global reputation)
    send(
        &mut svm,
        ix_register_agent(&org.pubkey(), &agent.pubkey()),
        &org,
        &[],
    )
    .unwrap();

    // 4. Create the compartment + policy + compartment ATA via the real
    //    `create_compartment` instruction (funds from treasury, PDA-signed).
    let params = agent_trust_layer::instructions::CompartmentPolicyArgs {
        spend_cap_per_period: cfg.spend_cap_per_period,
        period_duration: cfg.period_duration,
        max_amount_per_tx: cfg.max_amount_per_tx,
        approval_threshold: cfg.approval_threshold,
        human_cosigner: cfg.human_cosigner,
        allowlist: cfg.allowlist.clone(),
        allowlist_enabled: cfg.allowlist_enabled,
    };
    send(
        &mut svm,
        ix_create_compartment(
            &org.pubkey(),
            &treasury,
            &agent.pubkey(),
            &mint,
            params,
            cfg.initial_fund,
        ),
        &org,
        &[],
    )
    .unwrap();

    let (compartment, _) = compartment_pda(&treasury, &agent.pubkey());
    let compartment_ata = ata(&compartment, &mint);
    let (policy, _) = policy_pda(&compartment);
    let (reputation, _) = reputation_pda(&agent.pubkey());

    Scenario {
        svm,
        org,
        mint,
        treasury,
        treasury_ata,
        agent,
        compartment,
        compartment_ata,
        policy,
        reputation,
    }
}
