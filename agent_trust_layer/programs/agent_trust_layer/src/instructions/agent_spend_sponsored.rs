use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{
    constants::*,
    error::AtlError,
    events::{AuditEvent, RebateEvent},
    instructions::agent_spend::roll_window_and_evaluate,
    state::{AgentCompartment, Campaign, CouponClip, Policy, ReputationRecord},
};

/// `agent_spend` routed through a clipped campaign. Policy evaluation is
/// identical (shared helper) except a valid clip authorizes the campaign's
/// sponsored destinations even under an enabled allowlist. After settling, the
/// campaign vault pays the rebate — rebates never block or revert the spend.
/// Everything is Boxed: this context is as heavy as ApproveSpend (ATL-STACK-1).
#[derive(Accounts)]
pub struct AgentSpendSponsored<'info> {
    pub agent_authority: Signer<'info>,

    #[account(
        has_one = mint,
        seeds = [COMPARTMENT_SEED, compartment.treasury.as_ref(), agent_authority.key().as_ref()],
        bump = compartment.bump,
        constraint = compartment.agent_authority == agent_authority.key() @ AtlError::Unauthorized,
    )]
    pub compartment: Box<Account<'info, AgentCompartment>>,

    #[account(
        mut,
        seeds = [POLICY_SEED, compartment.key().as_ref()],
        bump = policy.bump,
        constraint = policy.compartment == compartment.key() @ AtlError::PolicyMismatch,
    )]
    pub policy: Box<Account<'info, Policy>>,

    #[account(
        mut,
        seeds = [REPUTATION_SEED, agent_authority.key().as_ref()],
        bump = reputation.bump,
    )]
    pub reputation: Box<Account<'info, ReputationRecord>>,

    #[account(
        mut,
        has_one = mint,
        seeds = [CAMPAIGN_SEED, campaign.sponsor_authority.as_ref(), &campaign.campaign_id.to_le_bytes()],
        bump = campaign.bump,
    )]
    pub campaign: Box<Account<'info, Campaign>>,

    #[account(
        mut,
        seeds = [CLIP_SEED, campaign.key().as_ref(), compartment.key().as_ref()],
        bump = clip.bump,
        constraint = clip.campaign == campaign.key() @ AtlError::ClipMismatch,
        constraint = clip.compartment == compartment.key() @ AtlError::ClipMismatch,
    )]
    pub clip: Box<Account<'info, CouponClip>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = compartment,
    )]
    pub compartment_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = mint,
        constraint = destination_ata.key() != compartment_ata.key() @ AtlError::SelfTransfer,
        constraint = destination_ata.key() != campaign_vault.key() @ AtlError::SelfTransfer,
    )]
    pub destination_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = campaign,
    )]
    pub campaign_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_agent_spend_sponsored(ctx: Context<AgentSpendSponsored>, amount: u64) -> Result<()> {
    require!(amount > 0, AtlError::InvalidAmount);

    let now = Clock::get()?.unix_timestamp;
    let dest_owner = ctx.accounts.destination_ata.owner;

    // Mis-routed client call, not a policy violation: hard error.
    require!(
        ctx.accounts
            .campaign
            .sponsored_destinations
            .contains(&dest_owner),
        AtlError::NotSponsoredDestination
    );

    let reason =
        roll_window_and_evaluate(&mut ctx.accounts.policy, amount, now, &dest_owner, true)?;

    if reason != REASON_OK {
        ctx.accounts.reputation.violations_blocked = ctx
            .accounts
            .reputation
            .violations_blocked
            .checked_add(1)
            .ok_or(AtlError::Overflow)?;
        ctx.accounts.reputation.last_activity = now;
        emit!(AuditEvent {
            agent: ctx.accounts.agent_authority.key(),
            compartment: ctx.accounts.compartment.key(),
            destination: dest_owner,
            amount,
            blocked: true,
            reason,
            timestamp: now,
        });
        return Ok(());
    }

    // Settle — identical compartment-PDA-signed CPI to agent_spend.
    let treasury = ctx.accounts.compartment.treasury;
    let agent = ctx.accounts.agent_authority.key();
    let comp_bump = ctx.accounts.compartment.bump;
    let decimals = ctx.accounts.mint.decimals;
    let comp_signer_seeds: &[&[&[u8]]] = &[&[
        COMPARTMENT_SEED,
        treasury.as_ref(),
        agent.as_ref(),
        &[comp_bump],
    ]];

    let cpi_ctx = CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        TransferChecked {
            from: ctx.accounts.compartment_ata.to_account_info(),
            mint: ctx.accounts.mint.to_account_info(),
            to: ctx.accounts.destination_ata.to_account_info(),
            authority: ctx.accounts.compartment.to_account_info(),
        },
        comp_signer_seeds,
    );
    token_interface::transfer_checked(cpi_ctx, amount, decimals)?;

    // Accounting + reputation (gross spend only; the rebate is not a spend).
    ctx.accounts.policy.spent_in_window = ctx
        .accounts
        .policy
        .spent_in_window
        .checked_add(amount)
        .ok_or(AtlError::Overflow)?;
    ctx.accounts.reputation.total_settled = ctx
        .accounts
        .reputation
        .total_settled
        .checked_add(amount)
        .ok_or(AtlError::Overflow)?;
    ctx.accounts.reputation.spend_count = ctx
        .accounts
        .reputation
        .spend_count
        .checked_add(1)
        .ok_or(AtlError::Overflow)?;
    ctx.accounts.reputation.last_activity = now;

    emit!(AuditEvent {
        agent,
        compartment: ctx.accounts.compartment.key(),
        destination: dest_owner,
        amount,
        blocked: false,
        reason: REASON_OK,
        timestamp: now,
    });

    // Rebate — best-effort, never blocks the settled spend. Zero when the
    // campaign is paused/expired, the per-compartment cap is hit, or the vault
    // is depleted (clamped, not reverted).
    let campaign_live = ctx.accounts.campaign.status == CAMPAIGN_ACTIVE
        && (ctx.accounts.campaign.end_time == 0 || now <= ctx.accounts.campaign.end_time);
    let mut rebate = 0u64;
    if campaign_live {
        rebate = amount
            .checked_mul(ctx.accounts.campaign.rebate_bps as u64)
            .ok_or(AtlError::Overflow)?
            .checked_div(BPS_DENOMINATOR)
            .ok_or(AtlError::Overflow)?;
        rebate = rebate
            .min(
                ctx.accounts
                    .campaign
                    .max_rebate_per_compartment
                    .saturating_sub(ctx.accounts.clip.rebate_claimed),
            )
            // Vault untouched by the settle CPI above, so no reload needed.
            .min(ctx.accounts.campaign_vault.amount);
    }

    if rebate > 0 {
        let sponsor_key = ctx.accounts.campaign.sponsor_authority;
        let id_bytes = ctx.accounts.campaign.campaign_id.to_le_bytes();
        let campaign_bump = ctx.accounts.campaign.bump;
        let campaign_signer_seeds: &[&[&[u8]]] = &[&[
            CAMPAIGN_SEED,
            sponsor_key.as_ref(),
            &id_bytes,
            &[campaign_bump],
        ]];

        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.campaign_vault.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.compartment_ata.to_account_info(),
                authority: ctx.accounts.campaign.to_account_info(),
            },
            campaign_signer_seeds,
        );
        token_interface::transfer_checked(cpi_ctx, rebate, decimals)?;

        ctx.accounts.clip.rebate_claimed = ctx
            .accounts
            .clip
            .rebate_claimed
            .checked_add(rebate)
            .ok_or(AtlError::Overflow)?;
        ctx.accounts.campaign.total_rebated = ctx
            .accounts
            .campaign
            .total_rebated
            .checked_add(rebate)
            .ok_or(AtlError::Overflow)?;
    }

    ctx.accounts.clip.spend_volume = ctx
        .accounts
        .clip
        .spend_volume
        .checked_add(amount)
        .ok_or(AtlError::Overflow)?;

    emit!(RebateEvent {
        campaign: ctx.accounts.campaign.key(),
        compartment: ctx.accounts.compartment.key(),
        agent,
        destination: dest_owner,
        spend_amount: amount,
        rebate_amount: rebate,
        timestamp: now,
    });

    Ok(())
}
