use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token_interface::{Mint, TokenAccount, TokenInterface},
};

use crate::{constants::*, state::Treasury};

#[derive(Accounts)]
pub struct InitializeTreasury<'info> {
    #[account(mut)]
    pub org_authority: Signer<'info>,

    #[account(
        init,
        payer = org_authority,
        space = Treasury::DISCRIMINATOR.len() + Treasury::INIT_SPACE,
        seeds = [TREASURY_SEED, org_authority.key().as_ref()],
        bump
    )]
    pub treasury: Account<'info, Treasury>,

    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        init,
        payer = org_authority,
        associated_token::mint = mint,
        associated_token::authority = treasury,
    )]
    pub treasury_ata: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_treasury(ctx: Context<InitializeTreasury>) -> Result<()> {
    let treasury = &mut ctx.accounts.treasury;
    treasury.authority = ctx.accounts.org_authority.key();
    treasury.mint = ctx.accounts.mint.key();
    treasury.total_deposited = 0;
    treasury.total_allocated = 0;
    treasury.compartment_count = 0;
    treasury.bump = ctx.bumps.treasury;
    treasury._reserved = [0u8; 32];
    Ok(())
}
