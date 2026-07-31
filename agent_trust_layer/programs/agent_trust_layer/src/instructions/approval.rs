use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{
    constants::*,
    error::AtlError,
    events::{AuditEvent, CosignEvent},
    state::{AgentCompartment, CosignerListing, PendingSpend, Policy, ReputationRecord},
};

// ---------------------------------------------------------------------------
// request_human_approval
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(amount: u64, destination_owner: Pubkey, nonce: u64)]
pub struct RequestHumanApproval<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub agent_authority: Signer<'info>,

    #[account(
        seeds = [COMPARTMENT_SEED, compartment.treasury.as_ref(), agent_authority.key().as_ref()],
        bump = compartment.bump,
        constraint = compartment.agent_authority == agent_authority.key() @ AtlError::Unauthorized,
    )]
    pub compartment: Account<'info, AgentCompartment>,

    #[account(
        seeds = [POLICY_SEED, compartment.key().as_ref()],
        bump = policy.bump,
    )]
    pub policy: Account<'info, Policy>,

    #[account(
        init,
        payer = payer,
        space = PendingSpend::DISCRIMINATOR.len() + PendingSpend::INIT_SPACE,
        seeds = [PENDING_SEED, compartment.key().as_ref(), &nonce.to_le_bytes()],
        bump
    )]
    pub pending: Account<'info, PendingSpend>,

    pub system_program: Program<'info, System>,
}

pub fn handle_request_human_approval(
    ctx: Context<RequestHumanApproval>,
    amount: u64,
    destination_owner: Pubkey,
    nonce: u64,
) -> Result<()> {
    require!(amount > 0, AtlError::InvalidAmount);
    // This flow only exists for spends above the threshold.
    require!(
        amount > ctx.accounts.policy.approval_threshold,
        AtlError::BelowApprovalThreshold
    );

    let now = Clock::get()?.unix_timestamp;
    let pending = &mut ctx.accounts.pending;
    pending.compartment = ctx.accounts.compartment.key();
    pending.agent_authority = ctx.accounts.agent_authority.key();
    pending.destination_owner = destination_owner;
    pending.amount = amount;
    pending.nonce = nonce;
    pending.created_at = now;
    pending.expires_at = now
        .checked_add(APPROVAL_TTL_SECONDS)
        .ok_or(AtlError::Overflow)?;
    pending.bump = ctx.bumps.pending;
    Ok(())
}

// ---------------------------------------------------------------------------
// approve_spend
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct ApproveSpend<'info> {
    /// Receives the pending account's rent on close.
    #[account(mut)]
    pub rent_destination: Signer<'info>,

    pub human_cosigner: Signer<'info>,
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
        constraint = policy.human_cosigner == human_cosigner.key() @ AtlError::Unauthorized,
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
        close = rent_destination,
        seeds = [PENDING_SEED, compartment.key().as_ref(), &pending.nonce.to_le_bytes()],
        bump = pending.bump,
        constraint = pending.compartment == compartment.key() @ AtlError::PolicyMismatch,
        constraint = pending.agent_authority == agent_authority.key() @ AtlError::Unauthorized,
    )]
    pub pending: Box<Account<'info, PendingSpend>>,

    // token:: (not associated_token::) — the compartment PDA owning the account
    // is what gates fund movement; skips an ATA re-derivation.
    #[account(
        mut,
        token::mint = mint,
        token::authority = compartment,
    )]
    pub compartment_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = mint,
        constraint = destination_ata.owner == pending.destination_owner @ AtlError::Unauthorized,
        constraint = destination_ata.key() != compartment_ata.key() @ AtlError::SelfTransfer,
    )]
    pub destination_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_program: Interface<'info, TokenInterface>,

    // Trailing optionals: pre-listing clients simply omit them (Anchor resolves
    // exhausted trailing accounts to None), so the original approve flow is
    // untouched. When present, the marketplace listing gets stats + a fee.
    #[account(
        mut,
        seeds = [COSIGNER_SEED, listing.authority.as_ref()],
        bump = listing.bump,
    )]
    pub listing: Option<Box<Account<'info, CosignerListing>>>,

    #[account(
        mut,
        token::mint = mint,
    )]
    pub cosigner_fee_ata: Option<Box<InterfaceAccount<'info, TokenAccount>>>,
}

pub fn handle_approve_spend(ctx: Context<ApproveSpend>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    require!(
        now <= ctx.accounts.pending.expires_at,
        AtlError::ApprovalExpired
    );
    // A compartment's PDA address is deterministic from (treasury, agent), so a
    // close+recreate reuses it. Reject a pending that was staged before the
    // current compartment incarnation so a stale approval can't settle against a
    // fresh policy.
    require!(
        ctx.accounts.pending.created_at >= ctx.accounts.compartment.created_at,
        AtlError::StalePending
    );

    let amount = ctx.accounts.pending.amount;
    let dest_owner = ctx.accounts.pending.destination_owner;

    // Rolling-window reset, then re-check the cap at execution time. Human co-sign
    // overrides per-tx max and the threshold, but NOT the period cap or allowlist.
    let window_end = ctx
        .accounts
        .policy
        .window_start
        .checked_add(ctx.accounts.policy.period_duration)
        .ok_or(AtlError::Overflow)?;
    if now >= window_end {
        ctx.accounts.policy.window_start = now;
        ctx.accounts.policy.spent_in_window = 0;
    }

    // The rolling cap binds human-approved spends too: it is the compartment's
    // blast-radius ceiling. If a legit over-cap invoice needs to clear, the org
    // raises the cap via set_policy (auditable) — approvals are never cap-exempt.
    // A cap-blocked approval reverts but leaves the PendingSpend intact, so it
    // succeeds on retry once the window rolls.
    require!(
        ctx.accounts
            .policy
            .spent_in_window
            .checked_add(amount)
            .ok_or(AtlError::Overflow)?
            <= ctx.accounts.policy.spend_cap_per_period,
        AtlError::SpendCapExceeded
    );
    if ctx.accounts.policy.allowlist_enabled {
        require!(
            ctx.accounts.policy.allowlist.contains(&dest_owner),
            AtlError::NotAllowlisted
        );
    }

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

    // --- Optional co-signer marketplace listing: stats + fee routing ---
    if let Some(listing) = ctx.accounts.listing.as_mut() {
        require!(
            listing.authority == ctx.accounts.policy.human_cosigner,
            AtlError::ListingMismatch
        );

        listing.approvals_count = listing
            .approvals_count
            .checked_add(1)
            .ok_or(AtlError::Overflow)?;
        listing.total_volume_cosigned = listing
            .total_volume_cosigned
            .checked_add(amount)
            .ok_or(AtlError::Overflow)?;

        let mut fee_paid = 0u64;
        let fee = listing.fee_per_approval;
        if listing.active && fee > 0 {
            if let Some(fee_ata) = ctx.accounts.cosigner_fee_ata.as_ref() {
                require!(
                    fee_ata.owner == listing.authority,
                    AtlError::ListingMismatch
                );
                // The settle CPI drained the compartment ATA; reload before
                // deciding whether the fee is affordable. A short balance skips
                // the fee — a service fee never blocks an approved settlement.
                ctx.accounts.compartment_ata.reload()?;
                if ctx.accounts.compartment_ata.amount >= fee {
                    let cpi_ctx = CpiContext::new_with_signer(
                        ctx.accounts.token_program.key(),
                        TransferChecked {
                            from: ctx.accounts.compartment_ata.to_account_info(),
                            mint: ctx.accounts.mint.to_account_info(),
                            to: fee_ata.to_account_info(),
                            authority: ctx.accounts.compartment.to_account_info(),
                        },
                        signer_seeds,
                    );
                    token_interface::transfer_checked(cpi_ctx, fee, decimals)?;
                    fee_paid = fee;
                }
            }
        }

        emit!(CosignEvent {
            cosigner: ctx.accounts.human_cosigner.key(),
            compartment: ctx.accounts.compartment.key(),
            amount,
            fee_paid,
            timestamp: now,
        });
    }

    Ok(())
}
