use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::AtlError,
    events::ClipEvent,
    state::{AgentCompartment, Campaign, CouponClip, Policy},
};

/// Org-gated: only `policy.authority` can enroll a compartment. Agents must not
/// be able to expand their own effective allowlist by clipping coupons.
#[derive(Accounts)]
pub struct ClipCoupon<'info> {
    #[account(mut)]
    pub org_authority: Signer<'info>,

    #[account(
        seeds = [COMPARTMENT_SEED, compartment.treasury.as_ref(), compartment.agent_authority.as_ref()],
        bump = compartment.bump,
    )]
    pub compartment: Box<Account<'info, AgentCompartment>>,

    #[account(
        seeds = [POLICY_SEED, compartment.key().as_ref()],
        bump = policy.bump,
        constraint = policy.authority == org_authority.key() @ AtlError::Unauthorized,
    )]
    pub policy: Box<Account<'info, Policy>>,

    #[account(
        mut,
        seeds = [CAMPAIGN_SEED, campaign.sponsor_authority.as_ref(), &campaign.campaign_id.to_le_bytes()],
        bump = campaign.bump,
        constraint = campaign.status == CAMPAIGN_ACTIVE @ AtlError::CampaignInactive,
        constraint = campaign.mint == compartment.mint @ AtlError::ClipMismatch,
    )]
    pub campaign: Box<Account<'info, Campaign>>,

    #[account(
        init,
        payer = org_authority,
        space = CouponClip::DISCRIMINATOR.len() + CouponClip::INIT_SPACE,
        seeds = [CLIP_SEED, campaign.key().as_ref(), compartment.key().as_ref()],
        bump
    )]
    pub clip: Box<Account<'info, CouponClip>>,

    pub system_program: Program<'info, System>,
}

pub fn handle_clip_coupon(ctx: Context<ClipCoupon>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    require!(
        ctx.accounts.campaign.end_time == 0 || now <= ctx.accounts.campaign.end_time,
        AtlError::CampaignExpired
    );

    let clip = &mut ctx.accounts.clip;
    clip.campaign = ctx.accounts.campaign.key();
    clip.compartment = ctx.accounts.compartment.key();
    clip.rebate_claimed = 0;
    clip.spend_volume = 0;
    clip.enrolled_at = now;
    clip.bump = ctx.bumps.clip;
    clip._reserved = [0u8; 16];

    ctx.accounts.campaign.clip_count = ctx
        .accounts
        .campaign
        .clip_count
        .checked_add(1)
        .ok_or(AtlError::Overflow)?;

    emit!(ClipEvent {
        campaign: ctx.accounts.campaign.key(),
        compartment: ctx.accounts.compartment.key(),
        org: ctx.accounts.org_authority.key(),
        clipped: true,
        timestamp: now,
    });

    Ok(())
}

/// Release a clip and reclaim its rent — but only once the campaign is over
/// (CLOSED or expired). While a campaign is live, unclip+re-clip would reset
/// `rebate_claimed` and defeat the per-compartment rebate cap.
#[derive(Accounts)]
pub struct UnclipCoupon<'info> {
    #[account(mut)]
    pub org_authority: Signer<'info>,

    #[account(
        seeds = [COMPARTMENT_SEED, compartment.treasury.as_ref(), compartment.agent_authority.as_ref()],
        bump = compartment.bump,
    )]
    pub compartment: Box<Account<'info, AgentCompartment>>,

    #[account(
        seeds = [POLICY_SEED, compartment.key().as_ref()],
        bump = policy.bump,
        constraint = policy.authority == org_authority.key() @ AtlError::Unauthorized,
    )]
    pub policy: Box<Account<'info, Policy>>,

    #[account(
        seeds = [CAMPAIGN_SEED, campaign.sponsor_authority.as_ref(), &campaign.campaign_id.to_le_bytes()],
        bump = campaign.bump,
    )]
    pub campaign: Box<Account<'info, Campaign>>,

    #[account(
        mut,
        close = org_authority,
        seeds = [CLIP_SEED, campaign.key().as_ref(), compartment.key().as_ref()],
        bump = clip.bump,
        constraint = clip.campaign == campaign.key() @ AtlError::ClipMismatch,
        constraint = clip.compartment == compartment.key() @ AtlError::ClipMismatch,
    )]
    pub clip: Box<Account<'info, CouponClip>>,
}

pub fn handle_unclip_coupon(ctx: Context<UnclipCoupon>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let campaign = &ctx.accounts.campaign;
    require!(
        campaign.status == CAMPAIGN_CLOSED || (campaign.end_time != 0 && now > campaign.end_time),
        AtlError::CampaignInactive
    );

    emit!(ClipEvent {
        campaign: campaign.key(),
        compartment: ctx.accounts.compartment.key(),
        org: ctx.accounts.org_authority.key(),
        clipped: false,
        timestamp: now,
    });

    Ok(())
}
