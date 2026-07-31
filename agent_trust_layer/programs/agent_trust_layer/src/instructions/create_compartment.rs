use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked},
};

use crate::{
    constants::*,
    error::AtlError,
    state::{AgentCompartment, Policy, ReputationRecord, Treasury},
};

/// Parameters for a compartment's initial policy. Grouped to keep the handler
/// signature readable.
#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CompartmentPolicyArgs {
    pub spend_cap_per_period: u64,
    pub period_duration: i64,
    pub max_amount_per_tx: u64,
    pub approval_threshold: u64,
    pub human_cosigner: Pubkey,
    pub allowlist: Vec<Pubkey>,
    pub allowlist_enabled: bool,
}

#[derive(Accounts)]
pub struct CreateCompartment<'info> {
    #[account(mut)]
    pub org_authority: Signer<'info>,

    // Seeds tie this to the org signer -> only the org can create compartments.
    #[account(
        mut,
        has_one = mint,
        seeds = [TREASURY_SEED, org_authority.key().as_ref()],
        bump = treasury.bump,
    )]
    pub treasury: Box<Account<'info, Treasury>>,

    /// CHECK: agent identity, used only as a seed.
    pub agent_authority: UncheckedAccount<'info>,

    // Referencing (not init) asserts the agent was registered first.
    #[account(
        seeds = [REPUTATION_SEED, agent_authority.key().as_ref()],
        bump = reputation.bump,
    )]
    pub reputation: Box<Account<'info, ReputationRecord>>,

    #[account(
        init,
        payer = org_authority,
        space = AgentCompartment::DISCRIMINATOR.len() + AgentCompartment::INIT_SPACE,
        seeds = [COMPARTMENT_SEED, treasury.key().as_ref(), agent_authority.key().as_ref()],
        bump
    )]
    pub compartment: Box<Account<'info, AgentCompartment>>,

    #[account(
        init,
        payer = org_authority,
        space = Policy::DISCRIMINATOR.len() + Policy::INIT_SPACE,
        seeds = [POLICY_SEED, compartment.key().as_ref()],
        bump
    )]
    pub policy: Box<Account<'info, Policy>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = treasury,
    )]
    pub treasury_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        init,
        payer = org_authority,
        associated_token::mint = mint,
        associated_token::authority = compartment,
    )]
    pub compartment_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_compartment(
    ctx: Context<CreateCompartment>,
    params: CompartmentPolicyArgs,
    initial_fund: u64,
) -> Result<()> {
    require!(params.period_duration > 0, AtlError::InvalidPeriod);
    require!(
        params.allowlist.len() <= MAX_ALLOWLIST,
        AtlError::AllowlistTooLong
    );
    // The human co-signer must be a distinct key from the agent: Solana dedups
    // signatures, so cosigner == agent would let one agent signature satisfy both
    // Signer roles in approve_spend, silently nullifying the human-approval gate.
    require!(
        params.human_cosigner != ctx.accounts.agent_authority.key(),
        AtlError::CosignerCannotBeAgent
    );

    let now = Clock::get()?.unix_timestamp;

    // --- Compartment ---
    ctx.accounts.compartment.treasury = ctx.accounts.treasury.key();
    ctx.accounts.compartment.agent_authority = ctx.accounts.agent_authority.key();
    ctx.accounts.compartment.mint = ctx.accounts.mint.key();
    ctx.accounts.compartment.total_funded = 0;
    ctx.accounts.compartment.created_at = now;
    ctx.accounts.compartment.bump = ctx.bumps.compartment;
    ctx.accounts.compartment._reserved = [0u8; 16];

    // --- Policy ---
    ctx.accounts.policy.compartment = ctx.accounts.compartment.key();
    ctx.accounts.policy.authority = ctx.accounts.org_authority.key();
    ctx.accounts.policy.human_cosigner = params.human_cosigner;
    ctx.accounts.policy.spend_cap_per_period = params.spend_cap_per_period;
    ctx.accounts.policy.period_duration = params.period_duration;
    ctx.accounts.policy.window_start = now;
    ctx.accounts.policy.spent_in_window = 0;
    ctx.accounts.policy.max_amount_per_tx = params.max_amount_per_tx;
    ctx.accounts.policy.approval_threshold = params.approval_threshold;
    ctx.accounts.policy.allowlist = params.allowlist;
    ctx.accounts.policy.allowlist_enabled = params.allowlist_enabled;
    ctx.accounts.policy.bump = ctx.bumps.policy;

    ctx.accounts.treasury.compartment_count = ctx
        .accounts
        .treasury
        .compartment_count
        .checked_add(1)
        .ok_or(AtlError::Overflow)?;

    // --- Optional initial funding (treasury PDA-signed) ---
    if initial_fund > 0 {
        let org_key = ctx.accounts.org_authority.key();
        let treasury_bump = ctx.accounts.treasury.bump;
        let decimals = ctx.accounts.mint.decimals;
        let signer_seeds: &[&[&[u8]]] = &[&[TREASURY_SEED, org_key.as_ref(), &[treasury_bump]]];

        let cpi_accounts = TransferChecked {
            from: ctx.accounts.treasury_ata.to_account_info(),
            mint: ctx.accounts.mint.to_account_info(),
            to: ctx.accounts.compartment_ata.to_account_info(),
            authority: ctx.accounts.treasury.to_account_info(),
        };
        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            cpi_accounts,
            signer_seeds,
        );
        token_interface::transfer_checked(cpi_ctx, initial_fund, decimals)?;

        ctx.accounts.treasury.total_allocated = ctx
            .accounts
            .treasury
            .total_allocated
            .checked_add(initial_fund)
            .ok_or(AtlError::Overflow)?;
        ctx.accounts.compartment.total_funded = ctx
            .accounts
            .compartment
            .total_funded
            .checked_add(initial_fund)
            .ok_or(AtlError::Overflow)?;
    }

    Ok(())
}
