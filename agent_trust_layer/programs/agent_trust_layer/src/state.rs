use anchor_lang::prelude::*;

/// One per organization. Holds USDC in a PDA-owned ATA — the single custodial/
/// fiat surface where the off-chain card->USDC ramp lands funds. Cold: never
/// written on the agent-spend hot path.
#[account]
#[derive(InitSpace)]
pub struct Treasury {
    pub authority: Pubkey,      // org key; gates all treasury-signing paths
    pub mint: Pubkey,           // USDC mint this treasury holds
    pub total_deposited: u64,   // lifetime funded in (audit)
    pub total_allocated: u64,   // lifetime pushed to compartments (audit)
    pub compartment_count: u32, // number of compartments created
    pub bump: u8,               // canonical bump, reused for signing
    pub _reserved: [u8; 32],    // upgrade headroom
}

/// One per agent under a treasury. A funded sub-vault with an isolated ATA.
/// Thin by design: live balance is the ATA `amount`, never shadowed here.
#[account]
#[derive(InitSpace)]
pub struct AgentCompartment {
    pub treasury: Pubkey,        // parent link (also a seed)
    pub agent_authority: Pubkey, // agent signing key (also a seed) -> isolation
    pub mint: Pubkey,
    pub total_funded: u64, // lifetime funded from treasury (audit)
    pub created_at: i64,
    pub bump: u8,
    pub _reserved: [u8; 16],
}

/// 1:1 with a compartment. The only account written on every spend (rolling
/// accumulator). Allowlist is pre-allocated to MAX so `set_policy` never reallocs.
#[account]
#[derive(InitSpace)]
pub struct Policy {
    pub compartment: Pubkey,
    pub authority: Pubkey,      // org; only editor
    pub human_cosigner: Pubkey, // required signer above threshold
    pub spend_cap_per_period: u64,
    pub period_duration: i64, // seconds
    pub window_start: i64,    // current rolling-window anchor
    pub spent_in_window: u64, // accumulator, reset when window rolls
    pub max_amount_per_tx: u64,
    pub approval_threshold: u64, // strictly above -> co-sign required
    #[max_len(10)]
    pub allowlist: Vec<Pubkey>, // destination *owner* wallets
    pub allowlist_enabled: bool,
    pub bump: u8,
}

/// Global per agent identity (keyed only by `agent_authority`), NOT scoped to an
/// org — this is what makes reputation portable and third-party verifiable.
#[account]
#[derive(InitSpace)]
pub struct ReputationRecord {
    pub agent_authority: Pubkey,
    pub total_settled: u64,      // sum of settled USDC (base units)
    pub spend_count: u64,        // successful spends
    pub violations_blocked: u64, // policy blocks recorded
    pub first_seen: i64,
    pub last_activity: i64,
    pub schema_version: u8,
    pub bump: u8,
    pub _reserved: [u8; 32],
}

/// Ephemeral. Created for an above-threshold spend; closed on approve (settle).
/// An expired pending is inert (approve_spend rejects it past `expires_at`) but
/// its rent is not auto-reclaimed — reclaiming it is a documented follow-up.
/// `nonce` seeds it uniquely and, combined with `close`, makes it replay-proof.
#[account]
#[derive(InitSpace)]
pub struct PendingSpend {
    pub compartment: Pubkey,
    pub agent_authority: Pubkey,
    pub destination_owner: Pubkey,
    pub amount: u64,
    pub nonce: u64,
    pub created_at: i64,
    pub expires_at: i64,
    pub bump: u8,
}
