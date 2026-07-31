use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    self, CloseAccount, Mint, TokenAccount, TokenInterface, TransferChecked,
};

use crate::{
    constants::*,
    error::AtlError,
    state::{AgentCompartment, Policy, Treasury},
};

/// Sweep a compartment's residual USDC back to the treasury and close the
/// compartment + policy (rent to the org). The agent's ReputationRecord is
/// deliberately NOT closed — it must persist to stay portable.
#[derive(Accounts)]
pub struct CloseCompartment<'info> {
    #[account(mut)]
    pub org_authority: Signer<'info>,

    #[account(
        mut,
        has_one = mint,
        seeds = [TREASURY_SEED, org_authority.key().as_ref()],
        bump = treasury.bump,
    )]
    pub treasury: Box<Account<'info, Treasury>>,

    /// CHECK: agent identity, used only as a seed.
    pub agent_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        close = org_authority,
        seeds = [COMPARTMENT_SEED, treasury.key().as_ref(), agent_authority.key().as_ref()],
        bump = compartment.bump,
        constraint = compartment.treasury == treasury.key() @ AtlError::Unauthorized,
    )]
    pub compartment: Box<Account<'info, AgentCompartment>>,

    #[account(
        mut,
        close = org_authority,
        seeds = [POLICY_SEED, compartment.key().as_ref()],
        bump = policy.bump,
        constraint = policy.compartment == compartment.key() @ AtlError::PolicyMismatch,
    )]
    pub policy: Box<Account<'info, Policy>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = compartment,
    )]
    pub compartment_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = treasury,
    )]
    pub treasury_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_close_compartment(ctx: Context<CloseCompartment>) -> Result<()> {
    let treasury = ctx.accounts.compartment.treasury;
    let agent = ctx.accounts.agent_authority.key();
    let comp_bump = ctx.accounts.compartment.bump;
    let signer_seeds: &[&[&[u8]]] = &[&[
        COMPARTMENT_SEED,
        treasury.as_ref(),
        agent.as_ref(),
        &[comp_bump],
    ]];

    // 1. Sweep any residual USDC back to the treasury.
    let residual = ctx.accounts.compartment_ata.amount;
    if residual > 0 {
        let decimals = ctx.accounts.mint.decimals;
        let cpi_accounts = TransferChecked {
            from: ctx.accounts.compartment_ata.to_account_info(),
            mint: ctx.accounts.mint.to_account_info(),
            to: ctx.accounts.treasury_ata.to_account_info(),
            authority: ctx.accounts.compartment.to_account_info(),
        };
        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            cpi_accounts,
            signer_seeds,
        );
        token_interface::transfer_checked(cpi_ctx, residual, decimals)?;
    }

    // 2. Close the (now-empty) compartment ATA so a future create_compartment for
    //    the same (treasury, agent) can re-init it. Rent goes back to the org.
    //    Without this, closing a compartment would be terminal per (treasury, agent).
    let close_accounts = CloseAccount {
        account: ctx.accounts.compartment_ata.to_account_info(),
        destination: ctx.accounts.org_authority.to_account_info(),
        authority: ctx.accounts.compartment.to_account_info(),
    };
    let close_ctx = CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        close_accounts,
        signer_seeds,
    );
    token_interface::close_account(close_ctx)?;

    Ok(())
}
