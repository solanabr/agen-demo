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
