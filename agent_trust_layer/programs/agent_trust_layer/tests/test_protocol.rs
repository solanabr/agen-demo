//! initialize_protocol / update_protocol_config — the fee-config singleton.
//!
//! `initialize_protocol` is gated to the hardcoded deployer key, which tests
//! cannot sign for; the positive path is exercised on devnet. Here we prove the
//! gate rejects everyone else, and test updates against an installed config.

mod common;

use common::*;
use solana_pubkey::Pubkey;
use solana_signer::Signer;

#[test]
fn initialize_rejects_non_admin() {
    let mut svm = new_svm();
    let rando = funded_keypair(&mut svm);

    let res = send(
        &mut svm,
        ix_initialize_protocol(&rando.pubkey(), 250, Pubkey::new_unique()),
        &rando,
        &[],
    );
    expect_err_custom(res, ERR_UNAUTHORIZED);
}

#[test]
fn update_by_admin_works() {
    let mut svm = new_svm();
    let admin = funded_keypair(&mut svm);
    let fee_dest = Pubkey::new_unique();
    let config_key = install_protocol_config(&mut svm, &admin.pubkey(), 250, &fee_dest);

    let new_dest = Pubkey::new_unique();
    send(
        &mut svm,
        ix_update_protocol_config(&admin.pubkey(), 100, new_dest),
        &admin,
        &[],
    )
    .unwrap();

    let config = fetch_protocol(&svm, &config_key);
    assert_eq!(config.fee_bps, 100);
    assert_eq!(config.fee_destination, new_dest);
    assert_eq!(config.admin, admin.pubkey());
}

#[test]
fn update_rejects_non_admin() {
    let mut svm = new_svm();
    let admin = funded_keypair(&mut svm);
    let rando = funded_keypair(&mut svm);
    install_protocol_config(&mut svm, &admin.pubkey(), 250, &Pubkey::new_unique());

    let res = send(
        &mut svm,
        ix_update_protocol_config(&rando.pubkey(), 0, Pubkey::new_unique()),
        &rando,
        &[],
    );
    expect_err_custom(res, ERR_UNAUTHORIZED);
}

#[test]
fn update_rejects_bps_over_10000() {
    let mut svm = new_svm();
    let admin = funded_keypair(&mut svm);
    install_protocol_config(&mut svm, &admin.pubkey(), 250, &Pubkey::new_unique());

    let res = send(
        &mut svm,
        ix_update_protocol_config(&admin.pubkey(), 10_001, Pubkey::new_unique()),
        &admin,
        &[],
    );
    expect_err_custom(res, ERR_INVALID_BPS);
}
