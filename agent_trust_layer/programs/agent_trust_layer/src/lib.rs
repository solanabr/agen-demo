pub mod constants;
pub mod error;
pub mod events;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi");

#[program]
pub mod agent_trust_layer {
    use super::*;

    /// Create the org treasury (the single custodial/fiat surface) and its ATA.
    pub fn initialize_treasury(ctx: Context<InitializeTreasury>) -> Result<()> {
        instructions::initialize_treasury::handle_initialize_treasury(ctx)
    }

    /// Fund the treasury (card->USDC ramp seam, or direct USDC deposit).
    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        instructions::deposit::handle_deposit(ctx, amount)
    }

    /// Non-custodial exit: org withdraws USDC from the treasury to its own wallet.
    pub fn withdraw_treasury(ctx: Context<WithdrawTreasury>, amount: u64) -> Result<()> {
        instructions::withdraw_treasury::handle_withdraw_treasury(ctx, amount)
    }

    /// Create an agent's global, portable reputation record.
    pub fn register_agent(ctx: Context<RegisterAgent>) -> Result<()> {
        instructions::register_agent::handle_register_agent(ctx)
    }

    /// Create an isolated per-agent compartment + policy, optionally funded.
    pub fn create_compartment(
        ctx: Context<CreateCompartment>,
        params: CompartmentPolicyArgs,
        initial_fund: u64,
    ) -> Result<()> {
        instructions::create_compartment::handle_create_compartment(ctx, params, initial_fund)
    }

    /// Update an existing compartment's policy (org only).
    pub fn set_policy(ctx: Context<SetPolicy>, params: UpdatePolicyArgs) -> Result<()> {
        instructions::set_policy::handle_set_policy(ctx, params)
    }

    /// Agent spends from its compartment within policy (blocks recorded, not reverted).
    pub fn agent_spend(ctx: Context<AgentSpend>, amount: u64) -> Result<()> {
        instructions::agent_spend::handle_agent_spend(ctx, amount)
    }

    /// Stage an above-threshold spend awaiting human co-signature.
    pub fn request_human_approval(
        ctx: Context<RequestHumanApproval>,
        amount: u64,
        destination_owner: Pubkey,
        nonce: u64,
    ) -> Result<()> {
        instructions::approval::handle_request_human_approval(ctx, amount, destination_owner, nonce)
    }

    /// Human co-signer + agent approve and settle a pending spend.
    pub fn approve_spend(ctx: Context<ApproveSpend>) -> Result<()> {
        instructions::approval::handle_approve_spend(ctx)
    }

    /// Sweep residual to treasury and close the compartment + policy (not reputation).
    pub fn close_compartment(ctx: Context<CloseCompartment>) -> Result<()> {
        instructions::close_compartment::handle_close_compartment(ctx)
    }
}
