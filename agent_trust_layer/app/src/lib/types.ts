import type { PublicKey } from "@solana/web3.js";
import type BN from "bn.js";

export interface TreasuryAccount {
  authority: PublicKey;
  mint: PublicKey;
  totalDeposited: BN;
  totalAllocated: BN;
  compartmentCount: number;
  bump: number;
}

export interface CompartmentAccount {
  treasury: PublicKey;
  agentAuthority: PublicKey;
  mint: PublicKey;
  totalFunded: BN;
  createdAt: BN;
  bump: number;
}

export interface PolicyAccount {
  compartment: PublicKey;
  authority: PublicKey;
  humanCosigner: PublicKey;
  spendCapPerPeriod: BN;
  periodDuration: BN;
  windowStart: BN;
  spentInWindow: BN;
  maxAmountPerTx: BN;
  approvalThreshold: BN;
  allowlist: PublicKey[];
  allowlistEnabled: boolean;
  bump: number;
}

export interface PendingSpendAccount {
  compartment: PublicKey;
  agentAuthority: PublicKey;
  destinationOwner: PublicKey;
  amount: BN;
  nonce: BN;
  createdAt: BN;
  expiresAt: BN;
  bump: number;
}

export interface ReputationAccount {
  agentAuthority: PublicKey;
  totalSettled: BN;
  spendCount: BN;
  violationsBlocked: BN;
  firstSeen: BN;
  lastActivity: BN;
  schemaVersion: number;
  bump: number;
}
