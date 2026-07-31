//! withdraw_treasury — the non-custodial exit (org pulls its own USDC out of the
//! treasury, treasury-PDA-signed).

mod common;

use common::*;
use solana_pubkey::Pubkey;
use solana_signer::Signer;

#[test]
fn org_withdraws_from_treasury() {
    let s = setup_scenario(PolicyConfig::permissive(Pubkey::new_unique()));
    let mut svm = s.svm;
    let org = s.org.insecure_clone();

    // Org-owned destination ATA (the depositor ATA from setup, now empty).
    let dest_ata = ata(&org.pubkey(), &s.mint);
    let treasury_before = token_balance(&svm, &s.treasury_ata);
    let dest_before = token_balance(&svm, &dest_ata);

    send(
        &mut svm,
        ix_withdraw_treasury(
            &org.pubkey(),
            &org.pubkey(),
            &dest_ata,
            &s.mint,
            100 * ONE_USDC,
        ),
        &org,
        &[],
    )
    .unwrap();

    assert_eq!(
        token_balance(&svm, &s.treasury_ata),
        treasury_before - 100 * ONE_USDC
    );
    assert_eq!(token_balance(&svm, &dest_ata), dest_before + 100 * ONE_USDC);
}

#[test]
fn withdraw_rejects_zero_amount() {
    let s = setup_scenario(PolicyConfig::permissive(Pubkey::new_unique()));
    let mut svm = s.svm;
    let org = s.org.insecure_clone();
    let dest_ata = ata(&org.pubkey(), &s.mint);

    let res = send(
        &mut svm,
        ix_withdraw_treasury(&org.pubkey(), &org.pubkey(), &dest_ata, &s.mint, 0),
        &org,
        &[],
    );
    expect_err_custom(res, ERR_INVALID_AMOUNT);
}

#[test]
fn withdraw_rejects_non_org_signer() {
    let s = setup_scenario(PolicyConfig::permissive(Pubkey::new_unique()));
    let mut svm = s.svm;
    let org = s.org.insecure_clone();
    let dest_ata = ata(&org.pubkey(), &s.mint);

    // Attacker signs but targets the org's real treasury PDA: the seeds
    // constraint [TREASURY_SEED, org_authority(attacker)] cannot match the org's
    // treasury address -> hard failure. No funds move.
    let attacker = funded_keypair(&mut svm);
    let treasury_before = token_balance(&svm, &s.treasury_ata);
    let res = send(
        &mut svm,
        // org_authority = attacker (signer), but treasury derived from the real org
        ix_withdraw_treasury(
            &attacker.pubkey(),
            &org.pubkey(),
            &dest_ata,
            &s.mint,
            10 * ONE_USDC,
        ),
        &attacker,
        &[],
    );
    assert!(res.is_err(), "non-org signer must not withdraw");
    assert_eq!(token_balance(&svm, &s.treasury_ata), treasury_before);
}
