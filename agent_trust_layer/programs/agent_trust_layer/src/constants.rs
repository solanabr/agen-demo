use anchor_lang::prelude::*;

/// PDA seed prefixes. Distinct constants prevent seed collisions across account types.
#[constant]
pub const TREASURY_SEED: &[u8] = b"treasury";
#[constant]
pub const COMPARTMENT_SEED: &[u8] = b"compartment";
#[constant]
pub const POLICY_SEED: &[u8] = b"policy";
#[constant]
pub const REPUTATION_SEED: &[u8] = b"reputation";
#[constant]
pub const PENDING_SEED: &[u8] = b"pending";

/// Maximum destination owners in a policy allowlist. Fully pre-allocated at
/// compartment creation so `set_policy` never needs a realloc.
pub const MAX_ALLOWLIST: usize = 10;

/// How long a pending (above-threshold) spend stays approvable before it expires.
pub const APPROVAL_TTL_SECONDS: i64 = 3_600;

/// Current on-chain reputation record schema version (portable decoding).
pub const REPUTATION_SCHEMA_VERSION: u8 = 1;

/// Audit-event reason codes. `REASON_OK` marks a settled spend; the rest mark
/// a policy block that was recorded (not reverted).
pub const REASON_OK: u8 = 0;
pub const REASON_MAX_PER_TX: u8 = 1;
pub const REASON_CAP_EXCEEDED: u8 = 2;
pub const REASON_NOT_ALLOWLISTED: u8 = 3;

#[constant]
pub const PROTOCOL_SEED: &[u8] = b"protocol";
#[constant]
pub const CAMPAIGN_SEED: &[u8] = b"campaign";
#[constant]
pub const CLIP_SEED: &[u8] = b"clip";
#[constant]
pub const COSIGNER_SEED: &[u8] = b"cosigner";

/// Only key allowed to create the ProtocolConfig singleton (the deployer).
pub const ADMIN_AUTHORITY: Pubkey = pubkey!("DPzdUBWCVBJx68mWXwSURq81k271gjbR9XPFhsfEMTya");

/// Maximum destination owners a campaign can sponsor.
pub const MAX_SPONSORED_DESTINATIONS: usize = 5;

pub const BPS_DENOMINATOR: u64 = 10_000;

/// Campaign lifecycle. CLOSED is terminal: the vault is drained and the account
/// is kept (not closed) so clips can verify the campaign is over before release.
pub const CAMPAIGN_ACTIVE: u8 = 0;
pub const CAMPAIGN_PAUSED: u8 = 1;
pub const CAMPAIGN_CLOSED: u8 = 2;

/// CampaignEvent action codes.
pub const CAMPAIGN_ACTION_CREATED: u8 = 0;
pub const CAMPAIGN_ACTION_FUNDED: u8 = 1;
pub const CAMPAIGN_ACTION_PAUSED: u8 = 2;
pub const CAMPAIGN_ACTION_RESUMED: u8 = 3;
pub const CAMPAIGN_ACTION_CLOSED: u8 = 4;
