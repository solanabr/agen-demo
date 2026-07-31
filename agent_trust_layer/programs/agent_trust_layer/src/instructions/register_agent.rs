use anchor_lang::prelude::*;

use crate::{constants::*, state::ReputationRecord};

/// Create the global, portable reputation record for an agent identity. Kept
/// separate from `create_compartment` because Anchor 1.0 forbids `init_if_needed`
/// and the record may already exist from a prior org.
#[derive(Accounts)]
pub struct RegisterAgent<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    /// CHECK: agent identity, used only as a seed.
    pub agent_authority: UncheckedAccount<'info>,

    #[account(
        init,
        payer = payer,
        space = ReputationRecord::DISCRIMINATOR.len() + ReputationRecord::INIT_SPACE,
        seeds = [REPUTATION_SEED, agent_authority.key().as_ref()],
        bump
    )]
    pub reputation: Account<'info, ReputationRecord>,

    pub system_program: Program<'info, System>,
}

pub fn handle_register_agent(ctx: Context<RegisterAgent>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let reputation = &mut ctx.accounts.reputation;
    reputation.agent_authority = ctx.accounts.agent_authority.key();
    reputation.total_settled = 0;
    reputation.spend_count = 0;
    reputation.violations_blocked = 0;
    reputation.first_seen = now;
    reputation.last_activity = now;
    reputation.schema_version = REPUTATION_SCHEMA_VERSION;
    reputation.bump = ctx.bumps.reputation;
    reputation._reserved = [0u8; 32];
    Ok(())
}
