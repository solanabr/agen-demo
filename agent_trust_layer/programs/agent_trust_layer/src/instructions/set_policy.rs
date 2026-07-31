use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::AtlError,
    state::{AgentCompartment, Policy},
};

/// Fields an org can update on an existing policy. Allowlist is capped at the
/// pre-allocated MAX so this never needs a realloc.
#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct UpdatePolicyArgs {
    pub spend_cap_per_period: u64,
    pub period_duration: i64,
    pub max_amount_per_tx: u64,
    pub approval_threshold: u64,
    pub human_cosigner: Pubkey,
    pub allowlist: Vec<Pubkey>,
    pub allowlist_enabled: bool,
}

#[derive(Accounts)]
pub struct SetPolicy<'info> {
    pub org_authority: Signer<'info>,

    #[account(
        seeds = [COMPARTMENT_SEED, compartment.treasury.as_ref(), compartment.agent_authority.as_ref()],
        bump = compartment.bump,
    )]
    pub compartment: Account<'info, AgentCompartment>,

    #[account(
        mut,
        seeds = [POLICY_SEED, compartment.key().as_ref()],
        bump = policy.bump,
        constraint = policy.authority == org_authority.key() @ AtlError::Unauthorized,
        constraint = policy.compartment == compartment.key() @ AtlError::PolicyMismatch,
    )]
    pub policy: Account<'info, Policy>,
}

pub fn handle_set_policy(ctx: Context<SetPolicy>, params: UpdatePolicyArgs) -> Result<()> {
    require!(params.period_duration > 0, AtlError::InvalidPeriod);
    require!(
        params.allowlist.len() <= MAX_ALLOWLIST,
        AtlError::AllowlistTooLong
    );
    // Co-signer must stay independent of the agent (see create_compartment).
    require!(
        params.human_cosigner != ctx.accounts.compartment.agent_authority,
        AtlError::CosignerCannotBeAgent
    );

    let policy = &mut ctx.accounts.policy;
    policy.spend_cap_per_period = params.spend_cap_per_period;
    policy.period_duration = params.period_duration;
    policy.max_amount_per_tx = params.max_amount_per_tx;
    policy.approval_threshold = params.approval_threshold;
    policy.human_cosigner = params.human_cosigner;
    policy.allowlist = params.allowlist;
    policy.allowlist_enabled = params.allowlist_enabled;
    Ok(())
}
