//! request_human_approval + approve_spend — the above-threshold co-sign flow.

mod common;

use common::*;
use solana_keypair::Keypair;
use solana_pubkey::Pubkey;
use solana_signer::Signer;

fn cfg_with_cosigner(cosigner: Pubkey) -> PolicyConfig {
    PolicyConfig {
        spend_cap_per_period: 1_000 * ONE_USDC,
        period_duration: 86_400,
        max_amount_per_tx: 50 * ONE_USDC,
        approval_threshold: 50 * ONE_USDC,
        human_cosigner: cosigner,
        allowlist: vec![],
        allowlist_enabled: false,
        initial_fund: 500 * ONE_USDC,
        treasury_deposit: 1_000 * ONE_USDC,
    }
}

#[test]
fn request_rejects_below_threshold() {
    let cosigner = Keypair::new();
    let mut s = setup_scenario(cfg_with_cosigner(cosigner.pubkey()));
    let agent = s.agent.insecure_clone();
    let org = s.org.insecure_clone();

    // amount 40 <= threshold 50 -> BelowApprovalThreshold.
    let res = send(
        &mut s.svm,
        ix_request_human_approval(
            &org.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            1,
            40 * ONE_USDC,
            Pubkey::new_unique(),
        ),
        &org,
        &[&agent],
    );
    assert!(res.is_err(), "at/below-threshold request must fail");
}

#[test]
fn request_above_threshold_creates_pending() {
    let cosigner = Keypair::new();
    let mut s = setup_scenario(cfg_with_cosigner(cosigner.pubkey()));
    let agent = s.agent.insecure_clone();
    let org = s.org.insecure_clone();
    let dest_owner = Pubkey::new_unique();
    let nonce = 5u64;
    let amount = 120 * ONE_USDC; // > threshold 50

    send(
        &mut s.svm,
        ix_request_human_approval(
            &org.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            amount,
            dest_owner,
        ),
        &org,
        &[&agent],
    )
    .unwrap();

    let (pending, bump) = pending_pda(&s.compartment, nonce);
    let p = fetch_pending(&s.svm, &pending);
    assert_eq!(p.compartment, s.compartment);
    assert_eq!(p.agent_authority, agent.pubkey());
    assert_eq!(p.destination_owner, dest_owner);
    assert_eq!(p.amount, amount);
    assert_eq!(p.nonce, nonce);
    assert_eq!(p.bump, bump);
    assert_eq!(p.expires_at, p.created_at + 3_600);
}

#[test]
fn full_approval_flow_settles_and_closes_pending() {
    let cosigner = Keypair::new();
    let mut s = setup_scenario(cfg_with_cosigner(cosigner.pubkey()));
    let agent = s.agent.insecure_clone();
    let org = s.org.insecure_clone();

    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut s.svm, &dest_owner, &s.mint, 0);
    let nonce = 7u64;
    let amount = 100 * ONE_USDC; // > threshold 50

    // 1. request
    send(
        &mut s.svm,
        ix_request_human_approval(
            &org.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            amount,
            dest_owner,
        ),
        &org,
        &[&agent],
    )
    .unwrap();
    let (pending, _) = pending_pda(&s.compartment, nonce);
    let pend = fetch_pending(&s.svm, &pending);
    assert_eq!(pend.amount, amount);
    assert_eq!(pend.destination_owner, dest_owner);

    let comp_before = token_balance(&s.svm, &s.compartment_ata);

    // 2. approve (rent_destination + human_cosigner + agent all sign)
    send(
        &mut s.svm,
        ix_approve_spend(
            &org.pubkey(),
            &cosigner.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            &s.mint,
            &dest_ata,
        ),
        &org,
        &[&cosigner, &agent],
    )
    .unwrap();

    assert_eq!(token_balance(&s.svm, &dest_ata), amount);
    assert_eq!(
        token_balance(&s.svm, &s.compartment_ata),
        comp_before - amount
    );
    // pending closed
    assert!(!account_exists(&s.svm, &pending));
    let r = fetch_reputation(&s.svm, &s.reputation);
    assert_eq!(r.total_settled, amount);
    assert_eq!(r.spend_count, 1);
}

#[test]
fn approve_rejects_wrong_cosigner() {
    let cosigner = Keypair::new();
    let mut s = setup_scenario(cfg_with_cosigner(cosigner.pubkey()));
    let agent = s.agent.insecure_clone();
    let org = s.org.insecure_clone();

    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut s.svm, &dest_owner, &s.mint, 0);
    let nonce = 3u64;

    send(
        &mut s.svm,
        ix_request_human_approval(
            &org.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            100 * ONE_USDC,
            dest_owner,
        ),
        &org,
        &[&agent],
    )
    .unwrap();

    // A different cosigner signs -> policy.human_cosigner constraint fails.
    let wrong = Keypair::new();
    let res = send(
        &mut s.svm,
        ix_approve_spend(
            &org.pubkey(),
            &wrong.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            &s.mint,
            &dest_ata,
        ),
        &org,
        &[&wrong, &agent],
    );
    assert!(res.is_err(), "wrong cosigner must fail");
}

#[test]
fn approve_rejects_expired_pending() {
    let cosigner = Keypair::new();
    let mut s = setup_scenario(cfg_with_cosigner(cosigner.pubkey()));
    let agent = s.agent.insecure_clone();
    let org = s.org.insecure_clone();

    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut s.svm, &dest_owner, &s.mint, 0);
    let nonce = 9u64;

    send(
        &mut s.svm,
        ix_request_human_approval(
            &org.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            100 * ONE_USDC,
            dest_owner,
        ),
        &org,
        &[&agent],
    )
    .unwrap();

    // Warp past the 3600s TTL.
    warp_seconds(&mut s.svm, 3_601);

    let res = send(
        &mut s.svm,
        ix_approve_spend(
            &org.pubkey(),
            &cosigner.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            &s.mint,
            &dest_ata,
        ),
        &org,
        &[&cosigner, &agent],
    );
    assert!(
        res.is_err(),
        "expired pending must fail with ApprovalExpired"
    );
}

#[test]
fn approve_over_cap_returns_spend_cap_exceeded() {
    // Phase C error-label fix: over-cap at approval time returns SpendCapExceeded
    // (previously mislabelled Overflow).
    let cosigner = Keypair::new();
    let mut cfg = cfg_with_cosigner(cosigner.pubkey());
    cfg.spend_cap_per_period = 30 * ONE_USDC; // low cap
    cfg.approval_threshold = 50 * ONE_USDC;
    let mut s = setup_scenario(cfg);
    let agent = s.agent.insecure_clone();
    let org = s.org.insecure_clone();

    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut s.svm, &dest_owner, &s.mint, 0);
    let nonce = 11u64;

    // 100 > threshold 50 -> valid request.
    send(
        &mut s.svm,
        ix_request_human_approval(
            &org.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            100 * ONE_USDC,
            dest_owner,
        ),
        &org,
        &[&agent],
    )
    .unwrap();

    // approve: 0 + 100 > cap 30 -> SpendCapExceeded.
    let res = send(
        &mut s.svm,
        ix_approve_spend(
            &org.pubkey(),
            &cosigner.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            &s.mint,
            &dest_ata,
        ),
        &org,
        &[&cosigner, &agent],
    );
    expect_err_custom(res, ERR_SPEND_CAP_EXCEEDED);
}

#[test]
fn approve_not_allowlisted_returns_not_allowlisted() {
    // Phase C error-label fix: allowlist miss at approval time returns
    // NotAllowlisted (previously mislabelled Unauthorized).
    let cosigner = Keypair::new();
    let mut cfg = cfg_with_cosigner(cosigner.pubkey());
    cfg.allowlist_enabled = true;
    cfg.allowlist = vec![Pubkey::new_unique()]; // some other owner
    cfg.approval_threshold = 50 * ONE_USDC;
    let mut s = setup_scenario(cfg);
    let agent = s.agent.insecure_clone();
    let org = s.org.insecure_clone();

    let dest_owner = Pubkey::new_unique(); // not on the allowlist
    let dest_ata = create_token_account(&mut s.svm, &dest_owner, &s.mint, 0);
    let nonce = 12u64;

    send(
        &mut s.svm,
        ix_request_human_approval(
            &org.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            100 * ONE_USDC,
            dest_owner,
        ),
        &org,
        &[&agent],
    )
    .unwrap();

    let res = send(
        &mut s.svm,
        ix_approve_spend(
            &org.pubkey(),
            &cosigner.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            &s.mint,
            &dest_ata,
        ),
        &org,
        &[&cosigner, &agent],
    );
    expect_err_custom(res, ERR_NOT_ALLOWLISTED);
}

#[test]
fn approve_stale_pending_across_close_recreate_fails() {
    // M1: a pending staged before a compartment was closed must NOT settle against
    // the freshly-recreated compartment/policy (pending.created_at < compartment
    // .created_at -> StalePending).
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let agent = funded_keypair(&mut svm);
    let cosigner_old = Keypair::new();
    let cosigner_new = Keypair::new();
    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, _) = treasury_pda(&org.pubkey());

    send(
        &mut svm,
        ix_initialize_treasury(&org.pubkey(), &mint),
        &org,
        &[],
    )
    .unwrap();
    let depositor_ata = create_token_account(&mut svm, &org.pubkey(), &mint, 1_000 * ONE_USDC);
    send(
        &mut svm,
        ix_deposit(
            &org.pubkey(),
            &depositor_ata,
            &treasury,
            &mint,
            1_000 * ONE_USDC,
        ),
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

    let make_params = |cosigner: Pubkey| agent_trust_layer::instructions::CompartmentPolicyArgs {
        spend_cap_per_period: 1_000 * ONE_USDC,
        period_duration: 86_400,
        max_amount_per_tx: 1_000 * ONE_USDC,
        approval_threshold: 50 * ONE_USDC,
        human_cosigner: cosigner,
        allowlist: vec![],
        allowlist_enabled: false,
    };

    // Compartment v1 + a staged pending (amount > threshold).
    send(
        &mut svm,
        ix_create_compartment(
            &org.pubkey(),
            &treasury,
            &agent.pubkey(),
            &mint,
            make_params(cosigner_old.pubkey()),
            200 * ONE_USDC,
        ),
        &org,
        &[],
    )
    .unwrap();
    let (compartment, _) = compartment_pda(&treasury, &agent.pubkey());
    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut svm, &dest_owner, &mint, 0);
    let nonce = 77u64;
    send(
        &mut svm,
        ix_request_human_approval(
            &org.pubkey(),
            &agent.pubkey(),
            &compartment,
            nonce,
            100 * ONE_USDC,
            dest_owner,
        ),
        &org,
        &[&agent],
    )
    .unwrap();
    let (pending, _) = pending_pda(&compartment, nonce);
    assert!(account_exists(&svm, &pending), "old pending staged");

    // Close, advance the clock, then recreate the SAME compartment (identical PDA,
    // so the old pending PDA still resolves) with a fresh policy.
    send(
        &mut svm,
        ix_close_compartment(&org.pubkey(), &treasury, &agent.pubkey(), &mint),
        &org,
        &[],
    )
    .unwrap();
    warp_seconds(&mut svm, 100); // recreated compartment.created_at > pending.created_at, still < TTL
    send(
        &mut svm,
        ix_create_compartment(
            &org.pubkey(),
            &treasury,
            &agent.pubkey(),
            &mint,
            make_params(cosigner_new.pubkey()),
            200 * ONE_USDC,
        ),
        &org,
        &[],
    )
    .unwrap();

    // The old pending survived the close; attempt to settle it against the new
    // compartment. Sign with the NEW policy's cosigner (so the cosigner constraint
    // passes) — it must still fail on StalePending, not settle.
    let res = send(
        &mut svm,
        ix_approve_spend(
            &org.pubkey(),
            &cosigner_new.pubkey(),
            &agent.pubkey(),
            &compartment,
            nonce,
            &mint,
            &dest_ata,
        ),
        &org,
        &[&cosigner_new, &agent],
    );
    expect_err_custom(res, ERR_STALE_PENDING);
    // No funds moved to the destination.
    assert_eq!(token_balance(&svm, &dest_ata), 0);
}
