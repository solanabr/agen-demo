use anchor_lang::prelude::*;

use crate::{constants::*, state::CosignerListing};

/// Anyone can list themselves as a professional co-signer. The listing is a
/// public directory entry + fee routing; it grants no authority by itself — a
/// policy must still name this key as its `human_cosigner`.
#[derive(Accounts)]
pub struct RegisterCosigner<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = CosignerListing::DISCRIMINATOR.len() + CosignerListing::INIT_SPACE,
        seeds = [COSIGNER_SEED, authority.key().as_ref()],
        bump
    )]
    pub listing: Account<'info, CosignerListing>,

    pub system_program: Program<'info, System>,
}

pub fn handle_register_cosigner(
    ctx: Context<RegisterCosigner>,
    fee_per_approval: u64,
) -> Result<()> {
    let listing = &mut ctx.accounts.listing;
    listing.authority = ctx.accounts.authority.key();
    listing.fee_per_approval = fee_per_approval;
    listing.active = true;
    listing.approvals_count = 0;
    listing.total_volume_cosigned = 0;
    listing.registered_at = Clock::get()?.unix_timestamp;
    listing.bump = ctx.bumps.listing;
    listing._reserved = [0u8; 16];
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateCosignerListing<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [COSIGNER_SEED, authority.key().as_ref()],
        bump = listing.bump,
        has_one = authority,
    )]
    pub listing: Account<'info, CosignerListing>,
}

pub fn handle_update_cosigner_listing(
    ctx: Context<UpdateCosignerListing>,
    fee_per_approval: u64,
    active: bool,
) -> Result<()> {
    let listing = &mut ctx.accounts.listing;
    listing.fee_per_approval = fee_per_approval;
    listing.active = active;
    Ok(())
}
