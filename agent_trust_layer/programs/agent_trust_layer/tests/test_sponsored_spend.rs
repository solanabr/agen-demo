//! agent_spend_sponsored — the campaign rebate path. Policy semantics must be
//! identical to agent_spend (shared evaluator); the clip additionally satisfies
//! the allowlist for sponsored destinations; rebates are best-effort and never
//! block the settled spend.

mod common;

use common::*;
use solana_keypair::Keypair;
use solana_pubkey::Pubkey;
use solana_signer::Signer;

const REBATE_BPS: u16 = 500; // 5%

struct SponsoredFixture {
    s: Scenario,
    sponsor: Keypair,
    campaign: Pubkey,
    vendor_owner: Pubkey,
    vendor_ata: Pubkey,
    fee_ata: Pubkey,
    sponsor_usdc: Pubkey,
}

/// Scenario (policy from `cfg`) + protocol + one active campaign sponsoring a
/// vendor destination, funded with `pool` USDC (post-fee), compartment clipped.
fn setup_sponsored(
    cfg: PolicyConfig,
    max_rebate_per_compartment: u64,
    pool: u64,
) -> SponsoredFixture {
    let mut s = setup_scenario(cfg);
    let fee_dest = Pubkey::new_unique();
    install_protocol_config(&mut s.svm, &s.org.pubkey(), 0, &fee_dest);
    let fee_ata = create_token_account(&mut s.svm, &fee_dest, &s.mint, 0);

    let sponsor = funded_keypair(&mut s.svm);
    let sponsor_usdc =
        create_token_account(&mut s.svm, &sponsor.pubkey(), &s.mint, 100_000 * ONE_USDC);
    let vendor_owner = Pubkey::new_unique();
    let vendor_ata = create_token_account(&mut s.svm, &vendor_owner, &s.mint, 0);

    let (campaign, _) = campaign_pda(&sponsor.pubkey(), 1);
    send(
        &mut s.svm,
        ix_create_campaign(
            &sponsor.pubkey(),
            &s.mint,
            1,
            campaign_name("Jupiter Swap Rebates"),
            REBATE_BPS,
            max_rebate_per_compartment,
            0,
            vec![vendor_owner],
        ),
        &sponsor.insecure_clone(),
        &[],
    )
    .unwrap();
    if pool > 0 {
        send(
            &mut s.svm,
            ix_fund_campaign(
                &sponsor.pubkey(),
                &sponsor_usdc,
                &campaign,
                &s.mint,
                &fee_ata,
                pool,
            ),
            &sponsor.insecure_clone(),
            &[],
        )
        .unwrap();
    }
    let org = s.org.insecure_clone();
    send(
        &mut s.svm,
        ix_clip_coupon(&org.pubkey(), &s.compartment, &campaign),
        &org,
        &[],
    )
    .unwrap();

    SponsoredFixture {
        s,
        sponsor,
        campaign,
        vendor_owner,
        vendor_ata,
        fee_ata,
        sponsor_usdc,
    }
}

fn permissive() -> PolicyConfig {
    PolicyConfig::permissive(Pubkey::new_unique())
}

fn spend_sponsored(f: &mut SponsoredFixture, amount: u64) -> Result<(), u64> {
    let agent = f.s.agent.insecure_clone();
    send(
        &mut f.s.svm,
        ix_agent_spend_sponsored(
            &agent.pubkey(),
            &f.s.compartment,
            &f.campaign,
            &f.s.mint,
            &f.vendor_ata,
            amount,
        ),
        &agent,
        &[],
    )
    .map(|_| ())
    .map_err(|_| 0)
}

#[test]
fn happy_path_settles_and_rebates() {
    let mut f = setup_sponsored(permissive(), 50 * ONE_USDC, 1_000 * ONE_USDC);
    let comp_before = token_balance(&f.s.svm, &f.s.compartment_ata);
    let vault = ata(&f.campaign, &f.s.mint);
    let vault_before = token_balance(&f.s.svm, &vault);

    let amount = 100 * ONE_USDC;
    let rebate = amount * REBATE_BPS as u64 / 10_000; // 5 USDC
    spend_sponsored(&mut f, amount).unwrap();

    assert_eq!(token_balance(&f.s.svm, &f.vendor_ata), amount);
    // Compartment: -100 spend, +5 rebate.
    assert_eq!(
        token_balance(&f.s.svm, &f.s.compartment_ata),
        comp_before - amount + rebate
    );
    assert_eq!(token_balance(&f.s.svm, &vault), vault_before - rebate);

    let (clip_key, _) = clip_pda(&f.campaign, &f.s.compartment);
    let clip = fetch_clip(&f.s.svm, &clip_key);
    assert_eq!(clip.rebate_claimed, rebate);
    assert_eq!(clip.spend_volume, amount);
    let c = fetch_campaign(&f.s.svm, &f.campaign);
    assert_eq!(c.total_rebated, rebate);

    // Policy counts the GROSS spend only; the rebate is not spend headroom.
    let p = fetch_policy(&f.s.svm, &f.s.policy);
    assert_eq!(p.spent_in_window, amount);
    let r = fetch_reputation(&f.s.svm, &f.s.reputation);
    assert_eq!(r.total_settled, amount);
    assert_eq!(r.spend_count, 1);
}

#[test]
fn non_sponsored_destination_is_hard_error() {
    let mut f = setup_sponsored(permissive(), 50 * ONE_USDC, 1_000 * ONE_USDC);
    let other_owner = Pubkey::new_unique();
    let other_ata = create_token_account(&mut f.s.svm, &other_owner, &f.s.mint, 0);
    let agent = f.s.agent.insecure_clone();

    let res = send(
        &mut f.s.svm,
        ix_agent_spend_sponsored(
            &agent.pubkey(),
            &f.s.compartment,
            &f.campaign,
            &f.s.mint,
            &other_ata,
            10 * ONE_USDC,
        ),
        &agent,
        &[],
    );
    expect_err_custom(res, ERR_NOT_SPONSORED);
}

#[test]
fn clip_satisfies_enabled_allowlist_for_sponsored_destination() {
    // allowlist enabled and EMPTY: a plain agent_spend to the vendor would be
    // recorded as NOT_ALLOWLISTED. The clip authorizes it on the sponsored path.
    let cfg = PolicyConfig {
        allowlist: vec![],
        allowlist_enabled: true,
        ..permissive()
    };
    let mut f = setup_sponsored(cfg, 50 * ONE_USDC, 1_000 * ONE_USDC);

    // Control: the plain path records a block (no transfer).
    let agent = f.s.agent.insecure_clone();
    send(
        &mut f.s.svm,
        ix_agent_spend(
            &agent.pubkey(),
            &f.s.compartment,
            &f.s.mint,
            &f.vendor_ata,
            10 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();
    assert_eq!(token_balance(&f.s.svm, &f.vendor_ata), 0);
    assert_eq!(
        fetch_reputation(&f.s.svm, &f.s.reputation).violations_blocked,
        1
    );

    // Sponsored path settles.
    spend_sponsored(&mut f, 10 * ONE_USDC).unwrap();
    assert_eq!(token_balance(&f.s.svm, &f.vendor_ata), 10 * ONE_USDC);
}

#[test]
fn per_tx_max_block_records_violation_and_pays_no_rebate() {
    let cfg = PolicyConfig {
        max_amount_per_tx: 20 * ONE_USDC,
        ..permissive()
    };
    let mut f = setup_sponsored(cfg, 50 * ONE_USDC, 1_000 * ONE_USDC);
    let comp_before = token_balance(&f.s.svm, &f.s.compartment_ata);

    spend_sponsored(&mut f, 30 * ONE_USDC).unwrap(); // succeeds as a recorded block

    assert_eq!(token_balance(&f.s.svm, &f.vendor_ata), 0);
    assert_eq!(token_balance(&f.s.svm, &f.s.compartment_ata), comp_before);
    let (clip_key, _) = clip_pda(&f.campaign, &f.s.compartment);
    assert_eq!(fetch_clip(&f.s.svm, &clip_key).rebate_claimed, 0);
    assert_eq!(
        fetch_reputation(&f.s.svm, &f.s.reputation).violations_blocked,
        1
    );
}

#[test]
fn above_threshold_is_hard_error() {
    let cfg = PolicyConfig {
        approval_threshold: 10 * ONE_USDC,
        ..permissive()
    };
    let mut f = setup_sponsored(cfg, 50 * ONE_USDC, 1_000 * ONE_USDC);
    let agent = f.s.agent.insecure_clone();
    let res = send(
        &mut f.s.svm,
        ix_agent_spend_sponsored(
            &agent.pubkey(),
            &f.s.compartment,
            &f.campaign,
            &f.s.mint,
            &f.vendor_ata,
            50 * ONE_USDC,
        ),
        &agent,
        &[],
    );
    expect_err_custom(res, atl_err(3)); // AboveThresholdRequiresApproval
}

#[test]
fn rebate_clamps_to_per_compartment_cap_then_zeroes() {
    // Cap of 3 USDC; a 100-USDC spend at 5% wants 5 but gets 3.
    let mut f = setup_sponsored(permissive(), 3 * ONE_USDC, 1_000 * ONE_USDC);

    spend_sponsored(&mut f, 100 * ONE_USDC).unwrap();
    let (clip_key, _) = clip_pda(&f.campaign, &f.s.compartment);
    assert_eq!(fetch_clip(&f.s.svm, &clip_key).rebate_claimed, 3 * ONE_USDC);

    // Cap exhausted: next sponsored spend settles with zero rebate.
    let comp_before = token_balance(&f.s.svm, &f.s.compartment_ata);
    spend_sponsored(&mut f, 100 * ONE_USDC).unwrap();
    assert_eq!(
        token_balance(&f.s.svm, &f.s.compartment_ata),
        comp_before - 100 * ONE_USDC
    );
    assert_eq!(fetch_clip(&f.s.svm, &clip_key).rebate_claimed, 3 * ONE_USDC);
}

#[test]
fn depleted_vault_clamps_rebate_and_never_blocks() {
    // Pool of 2 USDC (fee 0), rebate wants 5 -> pays 2, then 0.
    let mut f = setup_sponsored(permissive(), 50 * ONE_USDC, 2 * ONE_USDC);
    let vault = ata(&f.campaign, &f.s.mint);

    spend_sponsored(&mut f, 100 * ONE_USDC).unwrap();
    assert_eq!(token_balance(&f.s.svm, &vault), 0);
    let (clip_key, _) = clip_pda(&f.campaign, &f.s.compartment);
    assert_eq!(fetch_clip(&f.s.svm, &clip_key).rebate_claimed, 2 * ONE_USDC);

    // Empty vault: spend still settles, rebate 0.
    spend_sponsored(&mut f, 50 * ONE_USDC).unwrap();
    assert_eq!(fetch_clip(&f.s.svm, &clip_key).rebate_claimed, 2 * ONE_USDC);
    assert_eq!(token_balance(&f.s.svm, &f.vendor_ata), 150 * ONE_USDC);
}

#[test]
fn paused_campaign_settles_spend_with_zero_rebate() {
    let mut f = setup_sponsored(permissive(), 50 * ONE_USDC, 1_000 * ONE_USDC);
    let sponsor = f.sponsor.insecure_clone();
    send(
        &mut f.s.svm,
        ix_set_campaign_status(&sponsor.pubkey(), &f.campaign, 1),
        &sponsor,
        &[],
    )
    .unwrap();

    spend_sponsored(&mut f, 100 * ONE_USDC).unwrap();
    assert_eq!(token_balance(&f.s.svm, &f.vendor_ata), 100 * ONE_USDC);
    let (clip_key, _) = clip_pda(&f.campaign, &f.s.compartment);
    assert_eq!(fetch_clip(&f.s.svm, &clip_key).rebate_claimed, 0);
    // Volume still tracked for the sponsor.
    assert_eq!(fetch_clip(&f.s.svm, &clip_key).spend_volume, 100 * ONE_USDC);
}

#[test]
fn expired_campaign_settles_spend_with_zero_rebate() {
    let mut f = setup_sponsored(permissive(), 50 * ONE_USDC, 1_000 * ONE_USDC);

    // Give the campaign a near-future end_time by recreating: simpler — warp far
    // past any plausible end and use a second campaign with end_time set.
    let sponsor = f.sponsor.insecure_clone();
    let now = get_clock(&f.s.svm).unix_timestamp;
    let (campaign2, _) = campaign_pda(&sponsor.pubkey(), 2);
    send(
        &mut f.s.svm,
        ix_create_campaign(
            &sponsor.pubkey(),
            &f.s.mint,
            2,
            campaign_name("Ends Soon"),
            REBATE_BPS,
            50 * ONE_USDC,
            now + 60,
            vec![f.vendor_owner],
        ),
        &sponsor,
        &[],
    )
    .unwrap();
    send(
        &mut f.s.svm,
        ix_fund_campaign(
            &sponsor.pubkey(),
            &f.sponsor_usdc,
            &campaign2,
            &f.s.mint,
            &f.fee_ata,
            100 * ONE_USDC,
        ),
        &sponsor,
        &[],
    )
    .unwrap();
    let org = f.s.org.insecure_clone();
    send(
        &mut f.s.svm,
        ix_clip_coupon(&org.pubkey(), &f.s.compartment, &campaign2),
        &org,
        &[],
    )
    .unwrap();

    warp_seconds(&mut f.s.svm, 120); // past campaign2's end_time

    let agent = f.s.agent.insecure_clone();
    send(
        &mut f.s.svm,
        ix_agent_spend_sponsored(
            &agent.pubkey(),
            &f.s.compartment,
            &campaign2,
            &f.s.mint,
            &f.vendor_ata,
            10 * ONE_USDC,
        ),
        &agent,
        &[],
    )
    .unwrap();

    assert_eq!(token_balance(&f.s.svm, &f.vendor_ata), 10 * ONE_USDC);
    let (clip_key, _) = clip_pda(&campaign2, &f.s.compartment);
    assert_eq!(fetch_clip(&f.s.svm, &clip_key).rebate_claimed, 0);
}

#[test]
fn unclipped_compartment_cannot_use_sponsored_path() {
    let mut f = setup_sponsored(permissive(), 50 * ONE_USDC, 1_000 * ONE_USDC);

    // Second agent in the same org, NOT clipped into the campaign.
    let org = f.s.org.insecure_clone();
    let agent2 = funded_keypair(&mut f.s.svm);
    send(
        &mut f.s.svm,
        ix_register_agent(&org.pubkey(), &agent2.pubkey()),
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
        &mut f.s.svm,
        ix_create_compartment(
            &org.pubkey(),
            &f.s.treasury,
            &agent2.pubkey(),
            &f.s.mint,
            params,
            100 * ONE_USDC,
        ),
        &org,
        &[],
    )
    .unwrap();
    let (compartment2, _) = compartment_pda(&f.s.treasury, &agent2.pubkey());

    // No CouponClip exists for (campaign, compartment2): Anchor rejects the
    // uninitialized clip account before any transfer can happen.
    let res = send(
        &mut f.s.svm,
        ix_agent_spend_sponsored(
            &agent2.pubkey(),
            &compartment2,
            &f.campaign,
            &f.s.mint,
            &f.vendor_ata,
            10 * ONE_USDC,
        ),
        &agent2,
        &[],
    );
    assert!(res.is_err(), "sponsored spend without a clip must fail");
    assert_eq!(token_balance(&f.s.svm, &f.vendor_ata), 0);
}
