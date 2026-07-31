//! Treasury lifecycle: initialize_treasury, deposit, register_agent.

mod common;

use common::*;
use solana_signer::Signer;

#[test]
fn initialize_treasury_sets_fields_and_creates_ata() {
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, bump) = treasury_pda(&org.pubkey());
    let treasury_ata_addr = ata(&treasury, &mint);

    send(
        &mut svm,
        ix_initialize_treasury(&org.pubkey(), &mint),
        &org,
        &[],
    )
    .unwrap();

    let t = fetch_treasury(&svm, &treasury);
    assert_eq!(t.authority, org.pubkey());
    assert_eq!(t.mint, mint);
    assert_eq!(t.total_deposited, 0);
    assert_eq!(t.total_allocated, 0);
    assert_eq!(t.compartment_count, 0);
    assert_eq!(t.bump, bump);
    // treasury ATA created and empty
    assert_eq!(token_balance(&svm, &treasury_ata_addr), 0);
}

#[test]
fn deposit_moves_usdc_and_accumulates_total() {
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, _) = treasury_pda(&org.pubkey());
    let treasury_ata_addr = ata(&treasury, &mint);

    send(
        &mut svm,
        ix_initialize_treasury(&org.pubkey(), &mint),
        &org,
        &[],
    )
    .unwrap();

    let depositor_ata = create_token_account(&mut svm, &org.pubkey(), &mint, 100 * ONE_USDC);
    send(
        &mut svm,
        ix_deposit(
            &org.pubkey(),
            &depositor_ata,
            &treasury,
            &mint,
            40 * ONE_USDC,
        ),
        &org,
        &[],
    )
    .unwrap();

    assert_eq!(token_balance(&svm, &treasury_ata_addr), 40 * ONE_USDC);
    assert_eq!(token_balance(&svm, &depositor_ata), 60 * ONE_USDC);
    assert_eq!(
        fetch_treasury(&svm, &treasury).total_deposited,
        40 * ONE_USDC
    );
}

#[test]
fn deposit_rejects_zero_amount() {
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, _) = treasury_pda(&org.pubkey());
    send(
        &mut svm,
        ix_initialize_treasury(&org.pubkey(), &mint),
        &org,
        &[],
    )
    .unwrap();
    let depositor_ata = create_token_account(&mut svm, &org.pubkey(), &mint, 100 * ONE_USDC);

    let res = send(
        &mut svm,
        ix_deposit(&org.pubkey(), &depositor_ata, &treasury, &mint, 0),
        &org,
        &[],
    );
    assert!(res.is_err(), "zero-amount deposit must fail");
}

#[test]
fn register_agent_creates_global_reputation() {
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let agent = funded_keypair(&mut svm);
    let (reputation, bump) = reputation_pda(&agent.pubkey());

    send(
        &mut svm,
        ix_register_agent(&org.pubkey(), &agent.pubkey()),
        &org,
        &[],
    )
    .unwrap();

    let r = fetch_reputation(&svm, &reputation);
    assert_eq!(r.agent_authority, agent.pubkey());
    assert_eq!(r.total_settled, 0);
    assert_eq!(r.spend_count, 0);
    assert_eq!(r.violations_blocked, 0);
    assert!(r.first_seen > 0);
    assert_eq!(r.schema_version, 1);
    assert_eq!(r.bump, bump);
}
