use anchor_lang::prelude::*;

/// Emitted on every agent spend attempt — settled or blocked. Off-chain
/// dashboards/indexers consume this as the audit trail.
#[event]
pub struct AuditEvent {
    pub agent: Pubkey,
    pub compartment: Pubkey,
    pub destination: Pubkey,
    pub amount: u64,
    pub blocked: bool,
    pub reason: u8, // see constants::REASON_*
    pub timestamp: i64,
}

/// Campaign lifecycle changes (created/funded/paused/resumed/closed).
#[event]
pub struct CampaignEvent {
    pub campaign: Pubkey,
    pub sponsor: Pubkey,
    pub action: u8, // see constants::CAMPAIGN_ACTION_*
    pub amount: u64,
    pub timestamp: i64,
}

/// A compartment enrolled in (or released from) a campaign.
#[event]
pub struct ClipEvent {
    pub campaign: Pubkey,
    pub compartment: Pubkey,
    pub org: Pubkey,
    pub clipped: bool,
    pub timestamp: i64,
}

/// Emitted on every settled sponsored spend, including when the rebate paid
/// out as zero (paused/expired/depleted campaign or per-compartment cap hit).
#[event]
pub struct RebateEvent {
    pub campaign: Pubkey,
    pub compartment: Pubkey,
    pub agent: Pubkey,
    pub destination: Pubkey,
    pub spend_amount: u64,
    pub rebate_amount: u64,
    pub timestamp: i64,
}

/// A listed co-signer approved a spend (fee may be zero if skipped).
#[event]
pub struct CosignEvent {
    pub cosigner: Pubkey,
    pub compartment: Pubkey,
    pub amount: u64,
    pub fee_paid: u64,
    pub timestamp: i64,
}
