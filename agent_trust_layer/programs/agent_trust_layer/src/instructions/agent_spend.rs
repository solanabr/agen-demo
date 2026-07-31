use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{
    constants::*,
    error::AtlError,
    events::AuditEvent,
    state::{AgentCompartment, Policy, ReputationRecord},
};

/// Core flow. An agent spends from its own compartment, within policy. Policy
/// *blocks* (per-tx max, rolling cap, allowlist) are recorded as a no-op audit
/// event so `violations_blocked` persists — returning `Err` would revert it.
#[derive(Accounts)]
pub struct AgentSpend<'info> {
    pub agent_authority: Signer<'info>,

    #[account(
        has_one = mint,
        seeds = [COMPARTMENT_SEED, compartment.treasury.as_ref(), agent_authority.key().as_ref()],
        bump = compartment.bump,
        constraint = compartment.agent_authority == agent_authority.key() @ AtlError::Unauthorized,
    )]
    pub compartment: Account<'info, AgentCompartment>,

    #[account(
        mut,
        seeds = [POLICY_SEED, compartment.key().as_ref()],
        bump = policy.bump,
        constraint = policy.compartment == compartment.key() @ AtlError::PolicyMismatch,
    )]
    pub policy: Account<'info, Policy>,

    #[account(
        mut,
        seeds = [REPUTATION_SEED, agent_authority.key().as_ref()],
        bump = reputation.bump,
    )]
    pub reputation: Account<'info, ReputationRecord>,

    // token:: (not associated_token::) avoids re-deriving the ATA address
    // (find_program_address, ~1.5-3k CU) on the hot path. What gates fund
    // movement is that the compartment PDA OWNS this token account; the
    // canonical ATA is created in create_compartment.
    #[account(
        mut,
        token::mint = mint,
        token::authority = compartment,
    )]
    pub compartment_ata: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = mint,
        constraint = destination_ata.key() != compartment_ata.key() @ AtlError::SelfTransfer,
    )]
    pub destination_ata: InterfaceAccount<'info, TokenAccount>,

    pub mint: InterfaceAccount<'info, Mint>,
    pub token_program: Interface<'info, TokenInterface>,
}

/// Rolls the policy window, enforces the approval threshold (hard error), and
/// returns the blockable-check reason code. Shared by `agent_spend` and
/// `agent_spend_sponsored` so the two paths cannot drift; operates on plain
/// references to keep caller stack frames flat. `clip_authorizes_dest` lets a
/// valid coupon clip satisfy the allowlist check for sponsored destinations.
pub(crate) fn roll_window_and_evaluate(
    policy: &mut Policy,
    amount: u64,
    now: i64,
    dest_owner: &Pubkey,
    clip_authorizes_dest: bool,
) -> Result<u8> {
    // Rolling-window reset.
    let window_end = policy
        .window_start
        .checked_add(policy.period_duration)
        .ok_or(AtlError::Overflow)?;
    if now >= window_end {
        policy.window_start = now;
        policy.spent_in_window = 0;
    }

    // Above-threshold spends must go through the human-approval flow (hard error).
    require!(
        amount <= policy.approval_threshold,
        AtlError::AboveThresholdRequiresApproval
    );

    // Blockable policy checks (recorded, not reverted).
    let reason = if amount > policy.max_amount_per_tx {
        REASON_MAX_PER_TX
    } else if policy
        .spent_in_window
        .checked_add(amount)
        .ok_or(AtlError::Overflow)?
        > policy.spend_cap_per_period
    {
        REASON_CAP_EXCEEDED
    } else if policy.allowlist_enabled
        && !clip_authorizes_dest
        && !policy.allowlist.contains(dest_owner)
    {
        REASON_NOT_ALLOWLISTED
    } else {
        REASON_OK
    };
    Ok(reason)
}

pub fn handle_agent_spend(ctx: Context<AgentSpend>, amount: u64) -> Result<()> {
    require!(amount > 0, AtlError::InvalidAmount);

    let now = Clock::get()?.unix_timestamp;
    let dest_owner = ctx.accounts.destination_ata.owner;

    let reason =
        roll_window_and_evaluate(&mut ctx.accounts.policy, amount, now, &dest_owner, false)?;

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

    // Settle: compartment PDA-signed transfer. Seeds come from the validated
    // compartment's own fields — never from client args (blast-radius isolation).
    let treasury = ctx.accounts.compartment.treasury;
    let agent = ctx.accounts.agent_authority.key();
    let comp_bump = ctx.accounts.compartment.bump;
    let decimals = ctx.accounts.mint.decimals;
    let signer_seeds: &[&[&[u8]]] = &[&[
        COMPARTMENT_SEED,
        treasury.as_ref(),
        agent.as_ref(),
        &[comp_bump],
    ]];

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.compartment_ata.to_account_info(),
        mint: ctx.accounts.mint.to_account_info(),
        to: ctx.accounts.destination_ata.to_account_info(),
        authority: ctx.accounts.compartment.to_account_info(),
    };
    let cpi_ctx =
        CpiContext::new_with_signer(ctx.accounts.token_program.key(), cpi_accounts, signer_seeds);
    token_interface::transfer_checked(cpi_ctx, amount, decimals)?;

    // Accounting + reputation.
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

    Ok(())
}
