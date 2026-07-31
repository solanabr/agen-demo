//! create/fund/pause/close campaign + clip/unclip lifecycle.

mod common;

use common::*;
use solana_keypair::Keypair;
use solana_pubkey::Pubkey;
use solana_signer::Signer;

/// Scenario + installed protocol config (2.5% fee) + funded sponsor holding
/// USDC + a vendor destination. Returns everything the campaign flows need.
struct CampaignFixture {
    s: Scenario,
    sponsor: Keypair,
    sponsor_usdc: Pubkey,
    fee_ata: Pubkey,
    vendor_owner: Pubkey,
}

const FEE_BPS: u16 = 250;

fn setup_campaign_fixture() -> CampaignFixture {
    let mut s = setup_scenario(PolicyConfig::permissive(Pubkey::new_unique()));
    let admin = s.org.pubkey();
    let fee_dest = Pubkey::new_unique();
    install_protocol_config(&mut s.svm, &admin, FEE_BPS, &fee_dest);
    let fee_ata = create_token_account(&mut s.svm, &fee_dest, &s.mint, 0);

    let sponsor = funded_keypair(&mut s.svm);
    let sponsor_usdc =
        create_token_account(&mut s.svm, &sponsor.pubkey(), &s.mint, 10_000 * ONE_USDC);
    let vendor_owner = Pubkey::new_unique();

    CampaignFixture {
        s,
        sponsor,
        sponsor_usdc,
        fee_ata,
        vendor_owner,
    }
}

fn create_default_campaign(f: &mut CampaignFixture, campaign_id: u64) -> Pubkey {
    let (campaign, _) = campaign_pda(&f.sponsor.pubkey(), campaign_id);
    send(
        &mut f.s.svm,
        ix_create_campaign(
            &f.sponsor.pubkey(),
            &f.s.mint,
            campaign_id,
            campaign_name("Helius Infra Credits"),
            500, // 5% rebate
            50 * ONE_USDC,
            0,
            vec![f.vendor_owner],
        ),
        &f.sponsor.insecure_clone(),
        &[],
    )
    .unwrap();
    campaign
}

#[test]
fn create_campaign_sets_fields() {
    let mut f = setup_campaign_fixture();
    let campaign_key = create_default_campaign(&mut f, 1);

    let c = fetch_campaign(&f.s.svm, &campaign_key);
    assert_eq!(c.sponsor_authority, f.sponsor.pubkey());
    assert_eq!(c.mint, f.s.mint);
    assert_eq!(c.campaign_id, 1);
    assert_eq!(c.name, campaign_name("Helius Infra Credits"));
    assert_eq!(c.sponsored_destinations, vec![f.vendor_owner]);
    assert_eq!(c.rebate_bps, 500);
    assert_eq!(c.max_rebate_per_compartment, 50 * ONE_USDC);
    assert_eq!(c.status, 0); // ACTIVE
    assert_eq!(c.total_funded, 0);
    assert_eq!(c.clip_count, 0);
    // Vault ATA exists and is empty.
    assert_eq!(token_balance(&f.s.svm, &ata(&campaign_key, &f.s.mint)), 0);
}

#[test]
fn create_campaign_validates_inputs() {
    let mut f = setup_campaign_fixture();
    let sponsor = f.sponsor.insecure_clone();

    // rebate_bps = 0
    let res = send(
        &mut f.s.svm,
        ix_create_campaign(
            &sponsor.pubkey(),
            &f.s.mint,
            10,
            campaign_name("x"),
            0,
            0,
            0,
            vec![f.vendor_owner],
        ),
        &sponsor,
        &[],
    );
    expect_err_custom(res, ERR_INVALID_BPS);

    // rebate_bps > 10000
    let res = send(
        &mut f.s.svm,
        ix_create_campaign(
            &sponsor.pubkey(),
            &f.s.mint,
            11,
            campaign_name("x"),
            10_001,
            0,
            0,
            vec![f.vendor_owner],
        ),
        &sponsor,
        &[],
    );
    expect_err_custom(res, ERR_INVALID_BPS);

    // empty destination list
    let res = send(
        &mut f.s.svm,
        ix_create_campaign(
            &sponsor.pubkey(),
            &f.s.mint,
            12,
            campaign_name("x"),
            500,
            0,
            0,
            vec![],
        ),
        &sponsor,
        &[],
    );
    expect_err_custom(res, ERR_TOO_MANY_SPONSORED);

    // 6 destinations (max 5)
    let dests: Vec<Pubkey> = (0..6).map(|_| Pubkey::new_unique()).collect();
    let res = send(
        &mut f.s.svm,
        ix_create_campaign(
            &sponsor.pubkey(),
            &f.s.mint,
            13,
            campaign_name("x"),
            500,
            0,
            0,
            dests,
        ),
        &sponsor,
        &[],
    );
    expect_err_custom(res, ERR_TOO_MANY_SPONSORED);

    // end_time in the past
    let past = get_clock(&f.s.svm).unix_timestamp - 100;
    let res = send(
        &mut f.s.svm,
        ix_create_campaign(
            &sponsor.pubkey(),
            &f.s.mint,
            14,
            campaign_name("x"),
            500,
            0,
            past,
            vec![f.vendor_owner],
        ),
        &sponsor,
        &[],
    );
    expect_err_custom(res, ERR_CAMPAIGN_EXPIRED);
}

#[test]
fn fund_campaign_skims_exact_protocol_fee() {
    let mut f = setup_campaign_fixture();
    let campaign_key = create_default_campaign(&mut f, 1);
    let sponsor = f.sponsor.insecure_clone();

    let amount = 1_000 * ONE_USDC;
    let expected_fee = amount * FEE_BPS as u64 / 10_000; // 25 USDC
    send(
        &mut f.s.svm,
        ix_fund_campaign(
            &sponsor.pubkey(),
            &f.sponsor_usdc,
            &campaign_key,
            &f.s.mint,
            &f.fee_ata,
            amount,
        ),
        &sponsor,
        &[],
    )
    .unwrap();

    assert_eq!(token_balance(&f.s.svm, &f.fee_ata), expected_fee);
    assert_eq!(
        token_balance(&f.s.svm, &ata(&campaign_key, &f.s.mint)),
        amount - expected_fee
    );
    let c = fetch_campaign(&f.s.svm, &campaign_key);
    assert_eq!(c.total_funded, amount - expected_fee);
}

#[test]
fn anyone_can_fund_a_campaign() {
    let mut f = setup_campaign_fixture();
    let campaign_key = create_default_campaign(&mut f, 1);

    let community = funded_keypair(&mut f.s.svm);
    let community_usdc =
        create_token_account(&mut f.s.svm, &community.pubkey(), &f.s.mint, 100 * ONE_USDC);
    send(
        &mut f.s.svm,
        ix_fund_campaign(
            &community.pubkey(),
            &community_usdc,
            &campaign_key,
            &f.s.mint,
            &f.fee_ata,
            100 * ONE_USDC,
        ),
        &community,
        &[],
    )
    .unwrap();

    let c = fetch_campaign(&f.s.svm, &campaign_key);
    assert!(c.total_funded > 0);
}

#[test]
fn status_transitions_are_sponsor_gated() {
    let mut f = setup_campaign_fixture();
    let campaign_key = create_default_campaign(&mut f, 1);
    let sponsor = f.sponsor.insecure_clone();

    let rando = funded_keypair(&mut f.s.svm);
    let res = send(
        &mut f.s.svm,
        ix_set_campaign_status(&rando.pubkey(), &campaign_key, 1),
        &rando,
        &[],
    );
    expect_err_custom(res, ERR_UNAUTHORIZED);

    // Pause, then resume.
    send(
        &mut f.s.svm,
        ix_set_campaign_status(&sponsor.pubkey(), &campaign_key, 1),
        &sponsor,
        &[],
    )
    .unwrap();
    assert_eq!(fetch_campaign(&f.s.svm, &campaign_key).status, 1);
    send(
        &mut f.s.svm,
        ix_set_campaign_status(&sponsor.pubkey(), &campaign_key, 0),
        &sponsor,
        &[],
    )
    .unwrap();
    assert_eq!(fetch_campaign(&f.s.svm, &campaign_key).status, 0);

    // CLOSED (2) is not reachable via set_campaign_status.
    let res = send(
        &mut f.s.svm,
        ix_set_campaign_status(&sponsor.pubkey(), &campaign_key, 2),
        &sponsor,
        &[],
    );
    expect_err_custom(res, ERR_CAMPAIGN_INACTIVE);
}

#[test]
fn close_campaign_drains_vault_and_is_terminal() {
    let mut f = setup_campaign_fixture();
    let campaign_key = create_default_campaign(&mut f, 1);
    let sponsor = f.sponsor.insecure_clone();

    send(
        &mut f.s.svm,
        ix_fund_campaign(
            &sponsor.pubkey(),
            &f.sponsor_usdc,
            &campaign_key,
            &f.s.mint,
            &f.fee_ata,
            1_000 * ONE_USDC,
        ),
        &sponsor,
        &[],
    )
    .unwrap();
    let vault = ata(&campaign_key, &f.s.mint);
    let vault_balance = token_balance(&f.s.svm, &vault);
    let sponsor_before = token_balance(&f.s.svm, &f.sponsor_usdc);

    send(
        &mut f.s.svm,
        ix_close_campaign(&sponsor.pubkey(), &campaign_key, &f.s.mint, &f.sponsor_usdc),
        &sponsor,
        &[],
    )
    .unwrap();

    // Residual returned, vault account closed, campaign account kept as CLOSED.
    assert_eq!(
        token_balance(&f.s.svm, &f.sponsor_usdc),
        sponsor_before + vault_balance
    );
    assert!(!account_exists(&f.s.svm, &vault));
    assert_eq!(fetch_campaign(&f.s.svm, &campaign_key).status, 2);

    // Funding a closed campaign fails: the vault ATA is gone, so Anchor rejects
    // the uninitialized account (3012) before the status constraint even runs.
    let res = send(
        &mut f.s.svm,
        ix_fund_campaign(
            &sponsor.pubkey(),
            &f.sponsor_usdc,
            &campaign_key,
            &f.s.mint,
            &f.fee_ata,
            10 * ONE_USDC,
        ),
        &sponsor,
        &[],
    );
    assert!(res.is_err(), "funding a closed campaign must fail");
}

#[test]
fn clip_is_org_gated_and_campaign_must_be_active() {
    let mut f = setup_campaign_fixture();
    let campaign_key = create_default_campaign(&mut f, 1);
    let sponsor = f.sponsor.insecure_clone();
    let org = f.s.org.insecure_clone();

    // Non-org (the agent itself) cannot clip.
    let agent = f.s.agent.insecure_clone();
    let res = send(
        &mut f.s.svm,
        ix_clip_coupon(&agent.pubkey(), &f.s.compartment, &campaign_key),
        &agent,
        &[],
    );
    expect_err_custom(res, ERR_UNAUTHORIZED);

    // Paused campaign cannot be clipped.
    send(
        &mut f.s.svm,
        ix_set_campaign_status(&sponsor.pubkey(), &campaign_key, 1),
        &sponsor,
        &[],
    )
    .unwrap();
    let res = send(
        &mut f.s.svm,
        ix_clip_coupon(&org.pubkey(), &f.s.compartment, &campaign_key),
        &org,
        &[],
    );
    expect_err_custom(res, ERR_CAMPAIGN_INACTIVE);

    // Active campaign clips fine; clip_count bumps.
    send(
        &mut f.s.svm,
        ix_set_campaign_status(&sponsor.pubkey(), &campaign_key, 0),
        &sponsor,
        &[],
    )
    .unwrap();
    send(
        &mut f.s.svm,
        ix_clip_coupon(&org.pubkey(), &f.s.compartment, &campaign_key),
        &org,
        &[],
    )
    .unwrap();
    let (clip_key, _) = clip_pda(&campaign_key, &f.s.compartment);
    let clip = fetch_clip(&f.s.svm, &clip_key);
    assert_eq!(clip.campaign, campaign_key);
    assert_eq!(clip.compartment, f.s.compartment);
    assert_eq!(clip.rebate_claimed, 0);
    assert_eq!(fetch_campaign(&f.s.svm, &campaign_key).clip_count, 1);
}

#[test]
fn unclip_only_after_campaign_ends() {
    let mut f = setup_campaign_fixture();
    let campaign_key = create_default_campaign(&mut f, 1);
    let sponsor = f.sponsor.insecure_clone();
    let org = f.s.org.insecure_clone();

    send(
        &mut f.s.svm,
        ix_clip_coupon(&org.pubkey(), &f.s.compartment, &campaign_key),
        &org,
        &[],
    )
    .unwrap();

    // While the campaign is live, unclip is refused (re-clip would reset the
    // per-compartment rebate cap).
    let res = send(
        &mut f.s.svm,
        ix_unclip_coupon(&org.pubkey(), &f.s.compartment, &campaign_key),
        &org,
        &[],
    );
    expect_err_custom(res, ERR_CAMPAIGN_INACTIVE);

    // After close, unclip succeeds and the clip account's rent is reclaimed.
    send(
        &mut f.s.svm,
        ix_close_campaign(&sponsor.pubkey(), &campaign_key, &f.s.mint, &f.sponsor_usdc),
        &sponsor,
        &[],
    )
    .unwrap();
    send(
        &mut f.s.svm,
        ix_unclip_coupon(&org.pubkey(), &f.s.compartment, &campaign_key),
        &org,
        &[],
    )
    .unwrap();
    let (clip_key, _) = clip_pda(&campaign_key, &f.s.compartment);
    assert!(!account_exists(&f.s.svm, &clip_key));
}
