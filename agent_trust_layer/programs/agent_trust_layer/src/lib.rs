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

    /// One-time protocol bootstrap (deployer-gated): fee config singleton.
    pub fn initialize_protocol(
        ctx: Context<InitializeProtocol>,
        fee_bps: u16,
        fee_destination: Pubkey,
    ) -> Result<()> {
        instructions::protocol::handle_initialize_protocol(ctx, fee_bps, fee_destination)
    }

    /// Update protocol fee config (admin only).
    pub fn update_protocol_config(
        ctx: Context<UpdateProtocolConfig>,
        fee_bps: u16,
        fee_destination: Pubkey,
    ) -> Result<()> {
        instructions::protocol::handle_update_protocol_config(ctx, fee_bps, fee_destination)
    }

    /// Sponsor publishes a "sponsored rule": a rebate campaign over its destinations.
    pub fn create_campaign(
        ctx: Context<CreateCampaign>,
        campaign_id: u64,
        name: [u8; 32],
        rebate_bps: u16,
        max_rebate_per_compartment: u64,
        end_time: i64,
        sponsored_destinations: Vec<Pubkey>,
    ) -> Result<()> {
        instructions::campaign::handle_create_campaign(
            ctx,
            campaign_id,
            name,
            rebate_bps,
            max_rebate_per_compartment,
            end_time,
            sponsored_destinations,
        )
    }

    /// Fund a campaign's rebate vault (protocol fee skimmed here).
    pub fn fund_campaign(ctx: Context<FundCampaign>, amount: u64) -> Result<()> {
        instructions::campaign::handle_fund_campaign(ctx, amount)
    }

    /// Pause or resume a campaign (sponsor only).
    pub fn set_campaign_status(ctx: Context<SetCampaignStatus>, status: u8) -> Result<()> {
        instructions::campaign::handle_set_campaign_status(ctx, status)
    }

    /// Drain the vault to the sponsor and mark the campaign CLOSED (terminal).
    pub fn close_campaign(ctx: Context<CloseCampaign>) -> Result<()> {
        instructions::campaign::handle_close_campaign(ctx)
    }

    /// Org enrolls a compartment in a campaign ("clips the coupon").
    pub fn clip_coupon(ctx: Context<ClipCoupon>) -> Result<()> {
        instructions::clip::handle_clip_coupon(ctx)
    }

    /// Org releases a clip after the campaign ended (rent reclaimed).
    pub fn unclip_coupon(ctx: Context<UnclipCoupon>) -> Result<()> {
        instructions::clip::handle_unclip_coupon(ctx)
    }

    /// Agent spend routed through a clipped campaign; earns a vault-paid rebate.
    pub fn agent_spend_sponsored(ctx: Context<AgentSpendSponsored>, amount: u64) -> Result<()> {
        instructions::agent_spend_sponsored::handle_agent_spend_sponsored(ctx, amount)
    }

    /// List yourself in the public co-signer marketplace directory.
    pub fn register_cosigner(ctx: Context<RegisterCosigner>, fee_per_approval: u64) -> Result<()> {
        instructions::cosigner::handle_register_cosigner(ctx, fee_per_approval)
    }

    /// Update your co-signer listing (fee / active flag).
    pub fn update_cosigner_listing(
        ctx: Context<UpdateCosignerListing>,
        fee_per_approval: u64,
        active: bool,
    ) -> Result<()> {
        instructions::cosigner::handle_update_cosigner_listing(ctx, fee_per_approval, active)
    }
}
