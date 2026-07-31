//! create_compartment, set_policy, close_compartment.

mod common;

use common::*;
use solana_pubkey::Pubkey;
use solana_signer::Signer;

fn args(
    human_cosigner: Pubkey,
    period_duration: i64,
    allowlist: Vec<Pubkey>,
) -> agent_trust_layer::instructions::CompartmentPolicyArgs {
    agent_trust_layer::instructions::CompartmentPolicyArgs {
        spend_cap_per_period: 100 * ONE_USDC,
        period_duration,
        max_amount_per_tx: 50 * ONE_USDC,
        approval_threshold: 80 * ONE_USDC,
        human_cosigner,
        allowlist,
        allowlist_enabled: false,
    }
}

#[test]
fn create_compartment_funds_and_updates_treasury() {
    let cfg = PolicyConfig::permissive(Pubkey::new_unique());
    let s = setup_scenario(cfg);

    // compartment funded with initial_fund (500 USDC), treasury reduced.
    assert_eq!(token_balance(&s.svm, &s.compartment_ata), 500 * ONE_USDC);
    assert_eq!(token_balance(&s.svm, &s.treasury_ata), 500 * ONE_USDC);

    let t = fetch_treasury(&s.svm, &s.treasury);
    assert_eq!(t.compartment_count, 1);
    assert_eq!(t.total_allocated, 500 * ONE_USDC);
    assert_eq!(t.total_deposited, 1_000 * ONE_USDC);

    let c = fetch_compartment(&s.svm, &s.compartment);
    assert_eq!(c.treasury, s.treasury);
    assert_eq!(c.agent_authority, s.agent.pubkey());
    assert_eq!(c.total_funded, 500 * ONE_USDC);

    let p = fetch_policy(&s.svm, &s.policy);
    assert_eq!(p.compartment, s.compartment);
    assert_eq!(p.authority, s.org.pubkey());
    assert_eq!(p.spent_in_window, 0);
}

#[test]
fn create_compartment_rejects_zero_period() {
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let agent = funded_keypair(&mut svm);
    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, _) = treasury_pda(&org.pubkey());

    send(
        &mut svm,
        ix_initialize_treasury(&org.pubkey(), &mint),
        &org,
        &[],
    )
    .unwrap();
    send(
        &mut svm,
        ix_register_agent(&org.pubkey(), &agent.pubkey()),
        &org,
        &[],
    )
    .unwrap();

    let res = send(
        &mut svm,
        ix_create_compartment(
            &org.pubkey(),
            &treasury,
            &agent.pubkey(),
            &mint,
            args(Pubkey::new_unique(), 0, vec![]),
            0,
        ),
        &org,
        &[],
    );
    assert!(res.is_err(), "period_duration == 0 must fail");
}

#[test]
fn create_compartment_rejects_oversized_allowlist() {
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let agent = funded_keypair(&mut svm);
    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, _) = treasury_pda(&org.pubkey());

    send(
        &mut svm,
        ix_initialize_treasury(&org.pubkey(), &mint),
        &org,
        &[],
    )
    .unwrap();
    send(
        &mut svm,
        ix_register_agent(&org.pubkey(), &agent.pubkey()),
        &org,
        &[],
    )
    .unwrap();

    let oversized: Vec<Pubkey> = (0..11).map(|_| Pubkey::new_unique()).collect();
    let res = send(
        &mut svm,
        ix_create_compartment(
            &org.pubkey(),
            &treasury,
            &agent.pubkey(),
            &mint,
            args(Pubkey::new_unique(), 86_400, oversized),
            0,
        ),
        &org,
        &[],
    );
    assert!(res.is_err(), "allowlist > 10 must fail");
}

#[test]
fn set_policy_updates_fields_when_org_signs() {
    let cfg = PolicyConfig::permissive(Pubkey::new_unique());
    let mut s = setup_scenario(cfg);

    let new_cosigner = Pubkey::new_unique();
    let dest = Pubkey::new_unique();
    let params = agent_trust_layer::instructions::UpdatePolicyArgs {
        spend_cap_per_period: 42 * ONE_USDC,
        period_duration: 3_600,
        max_amount_per_tx: 7 * ONE_USDC,
        approval_threshold: 40 * ONE_USDC,
        human_cosigner: new_cosigner,
        allowlist: vec![dest],
        allowlist_enabled: true,
    };
    let org = s.org.insecure_clone();
    send(
        &mut s.svm,
        ix_set_policy(&org.pubkey(), &s.compartment, params),
        &org,
        &[],
    )
    .unwrap();

    let p = fetch_policy(&s.svm, &s.policy);
    assert_eq!(p.spend_cap_per_period, 42 * ONE_USDC);
    assert_eq!(p.period_duration, 3_600);
    assert_eq!(p.max_amount_per_tx, 7 * ONE_USDC);
    assert_eq!(p.approval_threshold, 40 * ONE_USDC);
    assert_eq!(p.human_cosigner, new_cosigner);
    assert!(p.allowlist_enabled);
    assert_eq!(p.allowlist, vec![dest]);
}

#[test]
fn create_compartment_rejects_cosigner_equal_agent() {
    // H1: human_cosigner must be independent of the agent.
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let agent = funded_keypair(&mut svm);
    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, _) = treasury_pda(&org.pubkey());
    send(
        &mut svm,
        ix_initialize_treasury(&org.pubkey(), &mint),
        &org,
        &[],
    )
    .unwrap();
    send(
        &mut svm,
        ix_register_agent(&org.pubkey(), &agent.pubkey()),
        &org,
        &[],
    )
    .unwrap();

    // human_cosigner == agent_authority -> CosignerCannotBeAgent.
    let res = send(
        &mut svm,
        ix_create_compartment(
            &org.pubkey(),
            &treasury,
            &agent.pubkey(),
            &mint,
            args(agent.pubkey(), 86_400, vec![]),
            0,
        ),
        &org,
        &[],
    );
    expect_err_custom(res, ERR_COSIGNER_CANNOT_BE_AGENT);
}

#[test]
fn set_policy_rejects_cosigner_equal_agent() {
    // H1: same guard on the update path.
    let cfg = PolicyConfig::permissive(Pubkey::new_unique());
    let mut s = setup_scenario(cfg);
    let org = s.org.insecure_clone();

    let params = agent_trust_layer::instructions::UpdatePolicyArgs {
        spend_cap_per_period: 100 * ONE_USDC,
        period_duration: 3_600,
        max_amount_per_tx: 10 * ONE_USDC,
        approval_threshold: 50 * ONE_USDC,
        human_cosigner: s.agent.pubkey(), // == compartment.agent_authority
        allowlist: vec![],
        allowlist_enabled: false,
    };
    let res = send(
        &mut s.svm,
        ix_set_policy(&org.pubkey(), &s.compartment, params),
        &org,
        &[],
    );
    expect_err_custom(res, ERR_COSIGNER_CANNOT_BE_AGENT);
}

#[test]
fn set_policy_rejects_wrong_signer() {
    let cfg = PolicyConfig::permissive(Pubkey::new_unique());
    let mut s = setup_scenario(cfg);

    // An attacker who is not the org authority.
    let attacker = funded_keypair(&mut s.svm);
    let params = agent_trust_layer::instructions::UpdatePolicyArgs {
        spend_cap_per_period: 1,
        period_duration: 3_600,
        max_amount_per_tx: 1,
        approval_threshold: 1,
        human_cosigner: Pubkey::new_unique(),
        allowlist: vec![],
        allowlist_enabled: false,
    };
    // Build the ix with the attacker as org_authority; the policy.authority
    // constraint (== org signer) must reject it.
    let res = send(
        &mut s.svm,
        ix_set_policy(&attacker.pubkey(), &s.compartment, params),
        &attacker,
        &[],
    );
    assert!(res.is_err(), "non-org signer must not edit policy");
}

#[test]
fn close_then_recreate_same_agent_succeeds() {
    // Phase C: close_compartment now also closes the compartment ATA, so the same
    // (treasury, agent) pair can be recreated (previously it bricked at ATA init).
    let cfg = PolicyConfig::permissive(Pubkey::new_unique());
    let mut s = setup_scenario(cfg);
    let org = s.org.insecure_clone();
    let agent = s.agent.insecure_clone();

    // Close the compartment created by setup_scenario.
    send(
        &mut s.svm,
        ix_close_compartment(&org.pubkey(), &s.treasury, &agent.pubkey(), &s.mint),
        &org,
        &[],
    )
    .unwrap();
    assert!(!account_exists(&s.svm, &s.compartment));
    assert!(
        !account_exists(&s.svm, &s.compartment_ata),
        "compartment ATA must be closed"
    );

    // Recreate for the SAME agent (reputation still exists) and fund it again.
    send(
        &mut s.svm,
        ix_create_compartment(
            &org.pubkey(),
            &s.treasury,
            &agent.pubkey(),
            &s.mint,
            args(Pubkey::new_unique(), 86_400, vec![]),
            120 * ONE_USDC,
        ),
        &org,
        &[],
    )
    .unwrap();

    // Recreated compartment is funded...
    assert_eq!(token_balance(&s.svm, &s.compartment_ata), 120 * ONE_USDC);
    assert_eq!(
        fetch_compartment(&s.svm, &s.compartment).total_funded,
        120 * ONE_USDC
    );

    // ...and usable: agent can spend from it (max_per_tx from args() is 50 USDC).
    let dest_ata = create_token_account(&mut s.svm, &Pubkey::new_unique(), &s.mint, 0);
    send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            20 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();
    assert_eq!(token_balance(&s.svm, &dest_ata), 20 * ONE_USDC);
}

#[test]
fn close_compartment_sweeps_and_preserves_reputation() {
    let cfg = PolicyConfig::permissive(Pubkey::new_unique());
    let mut s = setup_scenario(cfg);

    let treasury_before = token_balance(&s.svm, &s.treasury_ata);
    let compartment_before = token_balance(&s.svm, &s.compartment_ata);
    assert!(compartment_before > 0);

    let org = s.org.insecure_clone();
    send(
        &mut s.svm,
        ix_close_compartment(&org.pubkey(), &s.treasury, &s.agent.pubkey(), &s.mint),
        &org,
        &[],
    )
    .unwrap();

    // residual swept back to treasury
    assert_eq!(
        token_balance(&s.svm, &s.treasury_ata),
        treasury_before + compartment_before
    );
    // compartment + policy closed
    assert!(!account_exists(&s.svm, &s.compartment));
    assert!(!account_exists(&s.svm, &s.policy));
    // reputation still exists (portable)
    assert!(account_exists(&s.svm, &s.reputation));
}
