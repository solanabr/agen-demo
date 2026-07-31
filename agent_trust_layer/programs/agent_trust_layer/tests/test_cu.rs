//! Compute-unit profiling per instruction, measured end-to-end against the real
//! instructions.
//!
//! NOTE on tooling: Mollusk (the usual CU-isolation harness) does not compile
//! against this workspace's Solana/Agave 3.x stack — `mollusk-svm-keys` imports
//! `solana_transaction_context::TransactionAccount`, which was removed in 3.x
//! (verified against mollusk-svm 0.6.3 and 0.7.1; a broken shared dev-dep fails
//! the whole test crate). CU is therefore measured with LiteSVM's
//! `compute_units_consumed`; for single-instruction transactions this equals the
//! instruction's own program CU (the tx envelope adds none).
//!
//! Run with output:  cargo test --test test_cu -- --nocapture

mod common;

use common::*;
use solana_keypair::Keypair;
use solana_pubkey::Pubkey;
use solana_signer::Signer;

#[test]
fn cu_per_instruction() {
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let agent = funded_keypair(&mut svm);
    let cosigner = Keypair::new();
    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, _) = treasury_pda(&org.pubkey());

    // initialize_treasury
    let cu_init = send_cu(
        &mut svm,
        ix_initialize_treasury(&org.pubkey(), &mint),
        &org,
        &[],
    );

    // deposit
    let depositor_ata = create_token_account(&mut svm, &org.pubkey(), &mint, 2_000 * ONE_USDC);
    let cu_deposit = send_cu(
        &mut svm,
        ix_deposit(
            &org.pubkey(),
            &depositor_ata,
            &treasury,
            &mint,
            2_000 * ONE_USDC,
        ),
        &org,
        &[],
    );

    // register_agent
    let cu_register = send_cu(
        &mut svm,
        ix_register_agent(&org.pubkey(), &agent.pubkey()),
        &org,
        &[],
    );

    // create_compartment (funded from treasury)
    let params = agent_trust_layer::instructions::CompartmentPolicyArgs {
        spend_cap_per_period: 1_000 * ONE_USDC,
        period_duration: 86_400,
        max_amount_per_tx: 1_000 * ONE_USDC,
        approval_threshold: 50 * ONE_USDC,
        human_cosigner: cosigner.pubkey(),
        allowlist: vec![],
        allowlist_enabled: false,
    };
    let cu_create = send_cu(
        &mut svm,
        ix_create_compartment(
            &org.pubkey(),
            &treasury,
            &agent.pubkey(),
            &mint,
            params,
            500 * ONE_USDC,
        ),
        &org,
        &[],
    );
    let (compartment, _) = compartment_pda(&treasury, &agent.pubkey());

    // agent_spend (settled) — 10 <= max, <= threshold 50
    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut svm, &dest_owner, &mint, 0);
    let cu_spend_settle = send_cu(
        &mut svm,
        ix_agent_spend(
            &agent.pubkey(),
            &compartment,
            &mint,
            &dest_ata,
            10 * ONE_USDC,
        ),
        &agent,
        &[],
    );

    // set_policy — tighten max_per_tx to 1 so the next spend is a recorded block
    let tighten = agent_trust_layer::instructions::UpdatePolicyArgs {
        spend_cap_per_period: 1_000 * ONE_USDC,
        period_duration: 86_400,
        max_amount_per_tx: ONE_USDC,
        approval_threshold: 50 * ONE_USDC,
        human_cosigner: cosigner.pubkey(),
        allowlist: vec![],
        allowlist_enabled: false,
    };
    let cu_set_policy = send_cu(
        &mut svm,
        ix_set_policy(&org.pubkey(), &compartment, tighten),
        &org,
        &[],
    );

    // agent_spend (blocked no-op) — 10 > max_per_tx 1
    let cu_spend_block = send_cu(
        &mut svm,
        ix_agent_spend(
            &agent.pubkey(),
            &compartment,
            &mint,
            &dest_ata,
            10 * ONE_USDC,
        ),
        &agent,
        &[],
    );

    // request_human_approval — 100 > threshold 50
    let nonce = 1u64;
    let cu_request = send_cu(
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
    );

    // approve_spend — human_cosigner + agent co-sign, settles the pending
    let cu_approve = send_cu(
        &mut svm,
        ix_approve_spend(
            &org.pubkey(),
            &cosigner.pubkey(),
            &agent.pubkey(),
            &compartment,
            nonce,
            &mint,
            &dest_ata,
        ),
        &org,
        &[&cosigner, &agent],
    );

    // close_compartment — sweep residual back to treasury, close accounts
    let cu_close = send_cu(
        &mut svm,
        ix_close_compartment(&org.pubkey(), &treasury, &agent.pubkey(), &mint),
        &org,
        &[],
    );

    println!("\n================= CU per instruction (LiteSVM) =================");
    println!("initialize_treasury     : {:>7} CU", cu_init);
    println!("deposit                 : {:>7} CU", cu_deposit);
    println!("register_agent          : {:>7} CU", cu_register);
    println!("create_compartment      : {:>7} CU", cu_create);
    println!("agent_spend (settled)   : {:>7} CU", cu_spend_settle);
    println!("agent_spend (blocked)   : {:>7} CU", cu_spend_block);
    println!("set_policy              : {:>7} CU", cu_set_policy);
    println!("request_human_approval  : {:>7} CU", cu_request);
    println!("approve_spend           : {:>7} CU", cu_approve);
    println!("close_compartment       : {:>7} CU", cu_close);
    println!("===============================================================\n");

    assert!(
        cu_spend_settle > cu_spend_block,
        "settled spend should cost more than a block"
    );
    assert!(cu_create > 0 && cu_approve > 0 && cu_close > 0);
}

/// agent_spend_sponsored = agent_spend + campaign/clip accounting + one extra
/// token CPI (the rebate). Budget: plain settled spend is ~23.5k CU; allow the
/// sponsored path ~2x that before flagging a regression.
#[test]
fn cu_sponsored_spend() {
    let mut s = setup_scenario(PolicyConfig::permissive(Pubkey::new_unique()));
    let fee_dest = Pubkey::new_unique();
    install_protocol_config(&mut s.svm, &s.org.pubkey(), 0, &fee_dest);

    let sponsor = funded_keypair(&mut s.svm);
    let sponsor_usdc =
        create_token_account(&mut s.svm, &sponsor.pubkey(), &s.mint, 10_000 * ONE_USDC);
    let vendor_owner = Pubkey::new_unique();
    let vendor_ata = create_token_account(&mut s.svm, &vendor_owner, &s.mint, 0);
    let fee_ata = create_token_account(&mut s.svm, &fee_dest, &s.mint, 0);

    let (campaign, _) = campaign_pda(&sponsor.pubkey(), 1);
    send(
        &mut s.svm,
        ix_create_campaign(
            &sponsor.pubkey(),
            &s.mint,
            1,
            campaign_name("CU probe"),
            500,
            50 * ONE_USDC,
            0,
            vec![vendor_owner],
        ),
        &sponsor,
        &[],
    )
    .unwrap();
    send(
        &mut s.svm,
        ix_fund_campaign(
            &sponsor.pubkey(),
            &sponsor_usdc,
            &campaign,
            &s.mint,
            &fee_ata,
            1_000 * ONE_USDC,
        ),
        &sponsor,
        &[],
    )
    .unwrap();
    let org = s.org.insecure_clone();
    send(
        &mut s.svm,
        ix_clip_coupon(&org.pubkey(), &s.compartment, &campaign),
        &org,
        &[],
    )
    .unwrap();

    let agent = s.agent.insecure_clone();
    let cu_sponsored = send_cu(
        &mut s.svm,
        ix_agent_spend_sponsored(
            &agent.pubkey(),
            &s.compartment,
            &campaign,
            &s.mint,
            &vendor_ata,
            10 * ONE_USDC,
        ),
        &agent,
        &[],
    );
    println!("agent_spend_sponsored   : {:>7} CU", cu_sponsored);
    assert!(
        cu_sponsored < 50_000,
        "sponsored spend CU regression: {cu_sponsored}"
    );
}
