use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{constants::*, error::AtlError, state::Treasury};

/// Move USDC out of the treasury back to an org-controlled destination. This is
/// the non-custodial exit: the org (and only the org, via `has_one` + seeds) can
/// withdraw its own funds at any time. Mirrors the treasury-PDA-signed transfer
/// used to fund compartments.
#[derive(Accounts)]
pub struct WithdrawTreasury<'info> {
    pub org_authority: Signer<'info>,

    #[account(
        mut,
        has_one = mint,
        seeds = [TREASURY_SEED, org_authority.key().as_ref()],
        bump = treasury.bump,
    )]
    pub treasury: Box<Account<'info, Treasury>>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = treasury,
    )]
    pub treasury_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    // Org-supplied destination; the org signs, so it chooses where its funds go.
    #[account(
        mut,
        token::mint = mint,
        constraint = destination_ata.key() != treasury_ata.key() @ AtlError::SelfTransfer,
    )]
    pub destination_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_withdraw_treasury(ctx: Context<WithdrawTreasury>, amount: u64) -> Result<()> {
    require!(amount > 0, AtlError::InvalidAmount);

    let org_key = ctx.accounts.org_authority.key();
    let treasury_bump = ctx.accounts.treasury.bump;
    let decimals = ctx.accounts.mint.decimals;
    let signer_seeds: &[&[&[u8]]] = &[&[TREASURY_SEED, org_key.as_ref(), &[treasury_bump]]];

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.treasury_ata.to_account_info(),
        mint: ctx.accounts.mint.to_account_info(),
        to: ctx.accounts.destination_ata.to_account_info(),
        authority: ctx.accounts.treasury.to_account_info(),
    };
    let cpi_ctx =
        CpiContext::new_with_signer(ctx.accounts.token_program.key(), cpi_accounts, signer_seeds);
    token_interface::transfer_checked(cpi_ctx, amount, decimals)?;

    Ok(())
}
