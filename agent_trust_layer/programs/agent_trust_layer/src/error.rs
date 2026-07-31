use anchor_lang::prelude::*;

/// Single program error enum (Anchor 1.0 allows exactly one `#[error_code]`).
///
/// Note: routine *policy blocks* (over per-tx max, over the rolling cap, or a
/// destination that is not allowlisted) are NOT errors — they are recorded as a
/// no-op audit event so the on-chain `violations_blocked` counter persists. Only
/// bad input, arithmetic faults, and attack cases revert.
#[error_code]
pub enum AtlError {
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Source and destination token accounts must differ")]
    SelfTransfer,
    #[msg("Amount exceeds the approval threshold; use the human-approval flow")]
    AboveThresholdRequiresApproval,
    #[msg("Amount is at or below the approval threshold; use agent_spend directly")]
    BelowApprovalThreshold,
    #[msg("Pending approval has expired")]
    ApprovalExpired,
    #[msg("Allowlist exceeds the maximum number of entries")]
    AllowlistTooLong,
    #[msg("Period duration must be greater than zero")]
    InvalidPeriod,
    #[msg("Signer is not authorized for this action")]
    Unauthorized,
    #[msg("Policy does not belong to the provided compartment")]
    PolicyMismatch,
    #[msg("Spend would exceed the rolling period cap")]
    SpendCapExceeded,
    #[msg("Destination is not on the policy allowlist")]
    NotAllowlisted,
    #[msg("human_cosigner must be independent of the agent (co-sign would be a no-op)")]
    CosignerCannotBeAgent,
    #[msg("Pending spend predates the current compartment; stale approval rejected")]
    StalePending,
    #[msg("Basis points must be between 1 and 10000")]
    InvalidBps,
    #[msg("Campaign is paused or closed")]
    CampaignInactive,
    #[msg("Campaign end time has passed")]
    CampaignExpired,
    #[msg("Sponsored destination list is empty or exceeds the maximum")]
    TooManySponsoredDestinations,
    #[msg("Destination is not sponsored by this campaign; use agent_spend")]
    NotSponsoredDestination,
    #[msg("Coupon clip does not match this campaign/compartment")]
    ClipMismatch,
    #[msg("Cosigner listing does not belong to the policy's human cosigner")]
    ListingMismatch,
}
