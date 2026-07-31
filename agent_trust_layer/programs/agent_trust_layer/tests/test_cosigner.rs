//! register/update cosigner listings + the optional marketplace accounts on
//! approve_spend. Without a listing the approval path is byte-identical to the
//! pre-marketplace behavior (test_approval.rs runs unmodified as the proof).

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

/// Stage a pending above-threshold spend and return (nonce, dest_ata).
fn stage_pending(s: &mut Scenario, amount: u64, nonce: u64) -> Pubkey {
    let org = s.org.insecure_clone();
    let agent = s.agent.insecure_clone();
    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut s.svm, &dest_owner, &s.mint, 0);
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
    dest_ata
}

#[test]
fn register_and_update_listing() {
    let mut svm = new_svm();
    let cosigner = funded_keypair(&mut svm);

    send(
        &mut svm,
        ix_register_cosigner(&cosigner.pubkey(), 2 * ONE_USDC),
        &cosigner,
        &[],
    )
    .unwrap();
    let (listing_key, bump) = cosigner_pda(&cosigner.pubkey());
    let l = fetch_listing(&svm, &listing_key);
    assert_eq!(l.authority, cosigner.pubkey());
    assert_eq!(l.fee_per_approval, 2 * ONE_USDC);
    assert!(l.active);
    assert_eq!(l.approvals_count, 0);
    assert_eq!(l.bump, bump);

    send(
        &mut svm,
        ix_update_cosigner_listing(&cosigner.pubkey(), ONE_USDC, false),
        &cosigner,
        &[],
    )
    .unwrap();
    let l = fetch_listing(&svm, &listing_key);
    assert_eq!(l.fee_per_approval, ONE_USDC);
    assert!(!l.active);

    // Only the listing authority can update (seeds bind listing to signer).
    let rando = funded_keypair(&mut svm);
    let res = send(
        &mut svm,
        ix_update_cosigner_listing(&rando.pubkey(), 0, true),
        &rando,
        &[],
    );
    assert!(res.is_err(), "rando must not update someone's listing");
}

#[test]
fn approve_with_listing_pays_fee_and_updates_stats() {
    let cosigner = Keypair::new();
    let mut s = setup_scenario(cfg_with_cosigner(cosigner.pubkey()));
    let org = s.org.insecure_clone();
    let agent = s.agent.insecure_clone();
    s.svm.airdrop(&cosigner.pubkey(), 1_000_000_000).unwrap();

    let fee = 2 * ONE_USDC;
    send(
        &mut s.svm,
        ix_register_cosigner(&cosigner.pubkey(), fee),
        &cosigner,
        &[],
    )
    .unwrap();
    let cosigner_fee_ata = create_token_account(&mut s.svm, &cosigner.pubkey(), &s.mint, 0);

    let amount = 100 * ONE_USDC;
    let nonce = 1u64;
    let dest_ata = stage_pending(&mut s, amount, nonce);
    let comp_before = token_balance(&s.svm, &s.compartment_ata);

    send(
        &mut s.svm,
        ix_approve_spend_with_listing(
            &org.pubkey(),
            &cosigner.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            &s.mint,
            &dest_ata,
            &cosigner.pubkey(),
            &cosigner_fee_ata,
        ),
        &org,
        &[&cosigner, &agent],
    )
    .unwrap();

    assert_eq!(token_balance(&s.svm, &dest_ata), amount);
    assert_eq!(token_balance(&s.svm, &cosigner_fee_ata), fee);
    assert_eq!(
        token_balance(&s.svm, &s.compartment_ata),
        comp_before - amount - fee
    );
    let (listing_key, _) = cosigner_pda(&cosigner.pubkey());
    let l = fetch_listing(&s.svm, &listing_key);
    assert_eq!(l.approvals_count, 1);
    assert_eq!(l.total_volume_cosigned, amount);
    // The fee is a service charge, not spend headroom.
    assert_eq!(fetch_policy(&s.svm, &s.policy).spent_in_window, amount);
}

#[test]
fn listing_of_non_cosigner_is_rejected() {
    let cosigner = Keypair::new();
    let mut s = setup_scenario(cfg_with_cosigner(cosigner.pubkey()));
    let org = s.org.insecure_clone();
    let agent = s.agent.insecure_clone();
    s.svm.airdrop(&cosigner.pubkey(), 1_000_000_000).unwrap();

    // A different key registers a listing; passing it must fail ListingMismatch.
    let other = funded_keypair(&mut s.svm);
    send(
        &mut s.svm,
        ix_register_cosigner(&other.pubkey(), ONE_USDC),
        &other,
        &[],
    )
    .unwrap();
    let other_fee_ata = create_token_account(&mut s.svm, &other.pubkey(), &s.mint, 0);

    let nonce = 2u64;
    let dest_ata = stage_pending(&mut s, 100 * ONE_USDC, nonce);
    let res = send(
        &mut s.svm,
        ix_approve_spend_with_listing(
            &org.pubkey(),
            &cosigner.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            &s.mint,
            &dest_ata,
            &other.pubkey(),
            &other_fee_ata,
        ),
        &org,
        &[&cosigner, &agent],
    );
    expect_err_custom(res, ERR_LISTING_MISMATCH);
}

#[test]
fn inactive_listing_updates_stats_but_pays_no_fee() {
    let cosigner = Keypair::new();
    let mut s = setup_scenario(cfg_with_cosigner(cosigner.pubkey()));
    let org = s.org.insecure_clone();
    let agent = s.agent.insecure_clone();
    s.svm.airdrop(&cosigner.pubkey(), 1_000_000_000).unwrap();

    send(
        &mut s.svm,
        ix_register_cosigner(&cosigner.pubkey(), 2 * ONE_USDC),
        &cosigner,
        &[],
    )
    .unwrap();
    send(
        &mut s.svm,
        ix_update_cosigner_listing(&cosigner.pubkey(), 2 * ONE_USDC, false),
        &cosigner,
        &[],
    )
    .unwrap();
    let cosigner_fee_ata = create_token_account(&mut s.svm, &cosigner.pubkey(), &s.mint, 0);

    let amount = 80 * ONE_USDC;
    let nonce = 3u64;
    let dest_ata = stage_pending(&mut s, amount, nonce);

    send(
        &mut s.svm,
        ix_approve_spend_with_listing(
            &org.pubkey(),
            &cosigner.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            &s.mint,
            &dest_ata,
            &cosigner.pubkey(),
            &cosigner_fee_ata,
        ),
        &org,
        &[&cosigner, &agent],
    )
    .unwrap();

    assert_eq!(token_balance(&s.svm, &cosigner_fee_ata), 0);
    let (listing_key, _) = cosigner_pda(&cosigner.pubkey());
    let l = fetch_listing(&s.svm, &listing_key);
    assert_eq!(l.approvals_count, 1);
    assert_eq!(l.total_volume_cosigned, amount);
}

#[test]
fn unaffordable_fee_is_skipped_and_approval_still_settles() {
    let cosigner = Keypair::new();
    let mut s = setup_scenario(cfg_with_cosigner(cosigner.pubkey()));
    let org = s.org.insecure_clone();
    let agent = s.agent.insecure_clone();
    s.svm.airdrop(&cosigner.pubkey(), 1_000_000_000).unwrap();

    send(
        &mut s.svm,
        ix_register_cosigner(&cosigner.pubkey(), 10 * ONE_USDC),
        &cosigner,
        &[],
    )
    .unwrap();
    let cosigner_fee_ata = create_token_account(&mut s.svm, &cosigner.pubkey(), &s.mint, 0);

    // Drain-approve: spend 495 of the 500 in the compartment, leaving 5 < fee 10.
    let amount = 495 * ONE_USDC;
    let nonce = 4u64;
    let dest_ata = stage_pending(&mut s, amount, nonce);

    send(
        &mut s.svm,
        ix_approve_spend_with_listing(
            &org.pubkey(),
            &cosigner.pubkey(),
            &agent.pubkey(),
            &s.compartment,
            nonce,
            &s.mint,
            &dest_ata,
            &cosigner.pubkey(),
            &cosigner_fee_ata,
        ),
        &org,
        &[&cosigner, &agent],
    )
    .unwrap();

    assert_eq!(token_balance(&s.svm, &dest_ata), amount);
    assert_eq!(token_balance(&s.svm, &cosigner_fee_ata), 0); // fee skipped
    assert_eq!(token_balance(&s.svm, &s.compartment_ata), 5 * ONE_USDC);
    let (listing_key, _) = cosigner_pda(&cosigner.pubkey());
    assert_eq!(fetch_listing(&s.svm, &listing_key).approvals_count, 1);
}
