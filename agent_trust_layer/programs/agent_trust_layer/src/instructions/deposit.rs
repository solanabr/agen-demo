use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{constants::*, error::AtlError, state::Treasury};

/// Fund the org treasury. This is the integration seam for the off-chain
/// card->USDC ramp: the ramp service owns `depositor_ata` and calls this after
/// settling the corporate card. Crypto-native users call it directly.
#[derive(Accounts)]
pub struct Deposit<'info> {
    pub depositor: Signer<'info>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = depositor,
    )]
    pub depositor_ata: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        has_one = mint,
        seeds = [TREASURY_SEED, treasury.authority.as_ref()],
        bump = treasury.bump,
    )]
    pub treasury: Account<'info, Treasury>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = treasury,
    )]
    pub treasury_ata: InterfaceAccount<'info, TokenAccount>,

    pub mint: InterfaceAccount<'info, Mint>,
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
    require!(amount > 0, AtlError::InvalidAmount);

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.depositor_ata.to_account_info(),
        mint: ctx.accounts.mint.to_account_info(),
        to: ctx.accounts.treasury_ata.to_account_info(),
        authority: ctx.accounts.depositor.to_account_info(),
    };
    let cpi_ctx = CpiContext::new(ctx.accounts.token_program.key(), cpi_accounts);
    token_interface::transfer_checked(cpi_ctx, amount, ctx.accounts.mint.decimals)?;

    ctx.accounts.treasury.total_deposited = ctx
        .accounts
        .treasury
        .total_deposited
        .checked_add(amount)
        .ok_or(AtlError::Overflow)?;

    Ok(())
}
