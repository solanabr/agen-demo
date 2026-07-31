//! Cross-compartment isolation. Two agents (A, B) share one treasury. Agent A
//! must NOT be able to spend from agent B's compartment, and no instruction lets
//! an agent reach treasury funds directly.

mod common;

use common::*;
use litesvm::LiteSVM;
use solana_keypair::Keypair;
use solana_pubkey::Pubkey;
use solana_signer::Signer;

struct TwoAgents {
    svm: LiteSVM,
    mint: Pubkey,
    treasury_ata: Pubkey,
    agent_a: Keypair,
    comp_a: Pubkey,
    comp_a_ata: Pubkey,
    agent_b: Keypair,
    comp_b: Pubkey,
    comp_b_ata: Pubkey,
}

fn setup_two() -> TwoAgents {
    let mut svm = new_svm();
    let org = funded_keypair(&mut svm);
    let agent_a = funded_keypair(&mut svm);
    let agent_b = funded_keypair(&mut svm);
    let mint = create_mint(&mut svm, USDC_DECIMALS, &org.pubkey());
    let (treasury, _) = treasury_pda(&org.pubkey());
    let treasury_ata = ata(&treasury, &mint);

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

    // Two independent, correctly-derived compartments under one treasury, each
    // created + funded through the real `create_compartment` instruction.
    for agent in [&agent_a, &agent_b] {
        send(
            &mut svm,
            ix_register_agent(&org.pubkey(), &agent.pubkey()),
            &org,
            &[],
        )
        .unwrap();
        let params = agent_trust_layer::instructions::CompartmentPolicyArgs {
            spend_cap_per_period: 1_000 * ONE_USDC,
            period_duration: 86_400,
            max_amount_per_tx: 1_000 * ONE_USDC,
            approval_threshold: 1_000 * ONE_USDC,
            human_cosigner: Pubkey::new_unique(),
            allowlist: vec![],
            allowlist_enabled: false,
        };
        send(
            &mut svm,
            ix_create_compartment(
                &org.pubkey(),
                &treasury,
                &agent.pubkey(),
                &mint,
                params,
                200 * ONE_USDC,
            ),
            &org,
            &[],
        )
        .unwrap();
    }

    let (comp_a, _) = compartment_pda(&treasury, &agent_a.pubkey());
    let (comp_b, _) = compartment_pda(&treasury, &agent_b.pubkey());
    TwoAgents {
        comp_a_ata: ata(&comp_a, &mint),
        comp_b_ata: ata(&comp_b, &mint),
        svm,
        mint,
        treasury_ata,
        agent_a,
        comp_a,
        agent_b,
        comp_b,
    }
}

#[test]
fn agent_a_cannot_spend_agent_b_compartment() {
    let mut t = setup_two();
    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut t.svm, &dest_owner, &t.mint, 0);

    let b_before = token_balance(&t.svm, &t.comp_b_ata);
    let agent_a = t.agent_a.insecure_clone();

    // Agent A signs, but targets agent B's compartment/policy/ATA. The seed
    // constraint [compartment, treasury, agent_A] can't match compartment_B's
    // real PDA (derived with agent_B) -> hard failure.
    let ix = ix_agent_spend(
        &agent_a.pubkey(),
        &t.comp_b,
        &t.mint,
        &dest_ata,
        10 * ONE_USDC,
    );
    let res = send(&mut t.svm, ix, &agent_a, &[]);
    assert!(res.is_err(), "agent A must not spend agent B's compartment");

    // B's funds untouched, destination got nothing.
    assert_eq!(token_balance(&t.svm, &t.comp_b_ata), b_before);
    assert_eq!(token_balance(&t.svm, &dest_ata), 0);
}

#[test]
fn agent_a_spends_only_own_compartment_treasury_untouched() {
    let mut t = setup_two();
    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut t.svm, &dest_owner, &t.mint, 0);

    let treasury_before = token_balance(&t.svm, &t.treasury_ata);
    let b_before = token_balance(&t.svm, &t.comp_b_ata);
    let a_before = token_balance(&t.svm, &t.comp_a_ata);
    let agent_a = t.agent_a.insecure_clone();

    send(
        &mut t.svm,
        ix_agent_spend(
            &agent_a.pubkey(),
            &t.comp_a,
            &t.mint,
            &dest_ata,
            50 * ONE_USDC,
        ),
        &agent_a,
        &[],
    )
    .unwrap();

    // Only A's compartment drained; treasury and B untouched.
    assert_eq!(
        token_balance(&t.svm, &t.comp_a_ata),
        a_before - 50 * ONE_USDC
    );
    assert_eq!(token_balance(&t.svm, &t.treasury_ata), treasury_before);
    assert_eq!(token_balance(&t.svm, &t.comp_b_ata), b_before);
    assert_eq!(token_balance(&t.svm, &dest_ata), 50 * ONE_USDC);
}

#[test]
fn agent_b_signer_with_a_reputation_mismatch_fails() {
    // Agent B tries to spend its own compartment but pointing reputation/policy at
    // A's compartment: constructing the ix against comp_a with agent_b signer must
    // also fail the compartment seed/authority constraint.
    let mut t = setup_two();
    let dest_owner = Pubkey::new_unique();
    let dest_ata = create_token_account(&mut t.svm, &dest_owner, &t.mint, 0);
    let agent_b = t.agent_b.insecure_clone();

    let ix = ix_agent_spend(
        &agent_b.pubkey(),
        &t.comp_a,
        &t.mint,
        &dest_ata,
        10 * ONE_USDC,
    );
    let res = send(&mut t.svm, ix, &agent_b, &[]);
    assert!(res.is_err(), "agent B must not spend agent A's compartment");
    assert_eq!(token_balance(&t.svm, &t.comp_a_ata), 200 * ONE_USDC);
}
