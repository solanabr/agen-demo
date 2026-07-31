use anchor_lang::prelude::*;

use crate::{constants::*, error::AtlError, state::ProtocolConfig};

/// One-time protocol bootstrap. Gated to the deployer key so a squatter cannot
/// claim the singleton and route campaign fees to themselves.
#[derive(Accounts)]
pub struct InitializeProtocol<'info> {
    #[account(
        mut,
        constraint = admin.key() == ADMIN_AUTHORITY @ AtlError::Unauthorized,
    )]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = ProtocolConfig::DISCRIMINATOR.len() + ProtocolConfig::INIT_SPACE,
        seeds = [PROTOCOL_SEED],
        bump
    )]
    pub protocol_config: Account<'info, ProtocolConfig>,

    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_protocol(
    ctx: Context<InitializeProtocol>,
    fee_bps: u16,
    fee_destination: Pubkey,
) -> Result<()> {
    // 0 is allowed: a free protocol is a valid launch configuration.
    require!(fee_bps as u64 <= BPS_DENOMINATOR, AtlError::InvalidBps);

    let config = &mut ctx.accounts.protocol_config;
    config.admin = ctx.accounts.admin.key();
    config.fee_destination = fee_destination;
    config.fee_bps = fee_bps;
    config.bump = ctx.bumps.protocol_config;
    config._reserved = [0u8; 32];
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateProtocolConfig<'info> {
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump = protocol_config.bump,
        constraint = protocol_config.admin == admin.key() @ AtlError::Unauthorized,
    )]
    pub protocol_config: Account<'info, ProtocolConfig>,
}

pub fn handle_update_protocol_config(
    ctx: Context<UpdateProtocolConfig>,
    fee_bps: u16,
    fee_destination: Pubkey,
) -> Result<()> {
    require!(fee_bps as u64 <= BPS_DENOMINATOR, AtlError::InvalidBps);

    let config = &mut ctx.accounts.protocol_config;
    config.fee_destination = fee_destination;
    config.fee_bps = fee_bps;
    Ok(())
}
