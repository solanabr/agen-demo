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
