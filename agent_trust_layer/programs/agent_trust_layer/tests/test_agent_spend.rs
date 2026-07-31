//! agent_spend — the core policy-enforcement flow. Blocks are recorded as no-ops
//! (tx succeeds, no transfer, violations_blocked++); above-threshold is a hard error.

mod common;

use common::*;
use solana_pubkey::Pubkey;
use solana_signer::Signer;

/// Config with distinct caps so each block reason can be triggered in isolation.
fn cfg(
    max_per_tx: u64,
    cap: u64,
    threshold: u64,
    period: i64,
    allowlist: Vec<Pubkey>,
    allowlist_enabled: bool,
) -> PolicyConfig {
    PolicyConfig {
        spend_cap_per_period: cap,
        period_duration: period,
        max_amount_per_tx: max_per_tx,
        approval_threshold: threshold,
        human_cosigner: Pubkey::new_unique(),
        allowlist,
        allowlist_enabled,
        initial_fund: 500 * ONE_USDC,
        treasury_deposit: 1_000 * ONE_USDC,
    }
}

/// Fresh destination-owner + its (empty) ATA.
fn make_destination(s: &mut Scenario) -> (Pubkey, Pubkey) {
    let owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut s.svm, &owner, &s.mint, 0);
    (owner, dest_ata)
}

#[test]
fn happy_path_transfers_and_updates_reputation() {
    let mut s = setup_scenario(cfg(
        50 * ONE_USDC,
        100 * ONE_USDC,
        200 * ONE_USDC,
        86_400,
        vec![],
        false,
    ));
    let (_owner, dest_ata) = make_destination(&mut s);

    let treasury_before = token_balance(&s.svm, &s.treasury_ata);
    let comp_before = token_balance(&s.svm, &s.compartment_ata);
    let agent = s.agent.insecure_clone();

    send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            30 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();

    assert_eq!(token_balance(&s.svm, &dest_ata), 30 * ONE_USDC);
    assert_eq!(
        token_balance(&s.svm, &s.compartment_ata),
        comp_before - 30 * ONE_USDC
    );
    // treasury ATA is on the cold path — must be untouched.
    assert_eq!(token_balance(&s.svm, &s.treasury_ata), treasury_before);

    let p = fetch_policy(&s.svm, &s.policy);
    assert_eq!(p.spent_in_window, 30 * ONE_USDC);

    let r = fetch_reputation(&s.svm, &s.reputation);
    assert_eq!(r.total_settled, 30 * ONE_USDC);
    assert_eq!(r.spend_count, 1);
    assert_eq!(r.violations_blocked, 0);
}

#[test]
fn blocked_over_max_per_tx_is_noop_ok() {
    let mut s = setup_scenario(cfg(
        50 * ONE_USDC,
        1_000 * ONE_USDC,
        1_000 * ONE_USDC,
        86_400,
        vec![],
        false,
    ));
    let (_o, dest_ata) = make_destination(&mut s);
    let comp_before = token_balance(&s.svm, &s.compartment_ata);
    let agent = s.agent.insecure_clone();

    // 60 > max_per_tx 50, but <= threshold 1000 -> recorded block, tx Ok.
    send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            60 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();

    assert_eq!(token_balance(&s.svm, &dest_ata), 0);
    assert_eq!(token_balance(&s.svm, &s.compartment_ata), comp_before);
    let r = fetch_reputation(&s.svm, &s.reputation);
    assert_eq!(r.violations_blocked, 1);
    assert_eq!(r.spend_count, 0);
    assert_eq!(fetch_policy(&s.svm, &s.policy).spent_in_window, 0);
}

#[test]
fn blocked_over_rolling_cap_is_noop_ok() {
    let mut s = setup_scenario(cfg(
        50 * ONE_USDC,
        30 * ONE_USDC,
        1_000 * ONE_USDC,
        86_400,
        vec![],
        false,
    ));
    let (_o, dest_ata) = make_destination(&mut s);
    let comp_before = token_balance(&s.svm, &s.compartment_ata);
    let agent = s.agent.insecure_clone();

    // 40 <= max 50, <= threshold, but 0+40 > cap 30 -> block.
    send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            40 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();

    assert_eq!(token_balance(&s.svm, &s.compartment_ata), comp_before);
    assert_eq!(token_balance(&s.svm, &dest_ata), 0);
    assert_eq!(
        fetch_reputation(&s.svm, &s.reputation).violations_blocked,
        1
    );
}

#[test]
fn blocked_not_allowlisted_is_noop_ok() {
    // Allowlist enabled, containing a *different* owner than our destination.
    let allowed = Pubkey::new_unique();
    let mut s = setup_scenario(cfg(
        50 * ONE_USDC,
        1_000 * ONE_USDC,
        1_000 * ONE_USDC,
        86_400,
        vec![allowed],
        true,
    ));
    let (_o, dest_ata) = make_destination(&mut s); // owner not in allowlist
    let comp_before = token_balance(&s.svm, &s.compartment_ata);
    let agent = s.agent.insecure_clone();

    send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            10 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();

    assert_eq!(token_balance(&s.svm, &s.compartment_ata), comp_before);
    assert_eq!(
        fetch_reputation(&s.svm, &s.reputation).violations_blocked,
        1
    );
}

#[test]
fn allowlisted_destination_succeeds() {
    // Pre-compute the destination owner, put it on the allowlist.
    let owner = Pubkey::new_unique();
    let mut s = setup_scenario(cfg(
        50 * ONE_USDC,
        1_000 * ONE_USDC,
        1_000 * ONE_USDC,
        86_400,
        vec![owner],
        true,
    ));
    let dest_ata = create_token_account(&mut s.svm, &owner, &s.mint, 0);
    let agent = s.agent.insecure_clone();

    send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            10 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();

    assert_eq!(token_balance(&s.svm, &dest_ata), 10 * ONE_USDC);
    assert_eq!(fetch_reputation(&s.svm, &s.reputation).spend_count, 1);
}

#[test]
fn above_threshold_is_hard_error() {
    let mut s = setup_scenario(cfg(
        1_000 * ONE_USDC,
        1_000 * ONE_USDC,
        50 * ONE_USDC, // low threshold
        86_400,
        vec![],
        false,
    ));
    let (_o, dest_ata) = make_destination(&mut s);
    let agent = s.agent.insecure_clone();

    // 60 > threshold 50 -> AboveThresholdRequiresApproval hard error.
    let res = send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            60 * ONE_USDC,
        ),
        &agent,
        &[],
    );
    assert!(res.is_err(), "above-threshold spend must hard-error");
    // nothing recorded (tx reverted)
    assert_eq!(
        fetch_reputation(&s.svm, &s.reputation).violations_blocked,
        0
    );
}

#[test]
fn zero_amount_is_hard_error() {
    let mut s = setup_scenario(PolicyConfig::permissive(Pubkey::new_unique()));
    let (_o, dest_ata) = make_destination(&mut s);
    let agent = s.agent.insecure_clone();
    let res = send(
        &mut s.svm,
        ix_agent_spend(&agent.pubkey(), &s.compartment, &s.mint, &dest_ata, 0),
        &agent,
        &[],
    );
    assert!(res.is_err(), "zero amount must fail");
}

#[test]
fn rolling_window_resets_after_period() {
    let period = 1_000i64;
    let mut s = setup_scenario(cfg(
        90 * ONE_USDC,
        100 * ONE_USDC,
        1_000 * ONE_USDC,
        period,
        vec![],
        false,
    ));
    let (_o, dest_ata) = make_destination(&mut s);
    let agent = s.agent.insecure_clone();

    // Fill most of the window.
    send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            80 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();
    assert_eq!(
        fetch_policy(&s.svm, &s.policy).spent_in_window,
        80 * ONE_USDC
    );

    // A second 80 would exceed the 100 cap -> recorded block, no transfer.
    send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            80 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();
    assert_eq!(
        fetch_reputation(&s.svm, &s.reputation).violations_blocked,
        1
    );
    assert_eq!(token_balance(&s.svm, &dest_ata), 80 * ONE_USDC);

    let window_start_before = fetch_policy(&s.svm, &s.policy).window_start;

    // Warp past the period; the same 80 now succeeds and the window resets.
    warp_seconds(&mut s.svm, period + 1);
    send(
        &mut s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &s.compartment,
            &s.mint,
            &dest_ata,
            80 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();

    let p = fetch_policy(&s.svm, &s.policy);
    assert_eq!(
        p.spent_in_window,
        80 * ONE_USDC,
        "window reset then re-accumulated"
    );
    assert!(
        p.window_start > window_start_before,
        "window_start advanced"
    );
    assert_eq!(token_balance(&s.svm, &dest_ata), 160 * ONE_USDC);
    let r = fetch_reputation(&s.svm, &s.reputation);
    assert_eq!(r.spend_count, 2);
    assert_eq!(r.total_settled, 160 * ONE_USDC);
}
