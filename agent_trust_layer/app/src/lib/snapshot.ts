import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import rawSnapshot from "../generated/ecosystem-snapshot.json";
import type { EcosystemData } from "../hooks/useExplorerReads";
import type { AuditEntry } from "../hooks/useAuditEvents";
import type {
  TreasuryAccount,
  CompartmentAccount,
  PolicyAccount,
  ReputationAccount,
} from "./types";
import type {
  Decoded,
  CampaignAccount,
  CouponClipAccount,
  CosignerListingAccount,
} from "./campaigns";

// Reconstructs the baked JSON (PublicKeys as base58, BN/bigint as strings) into
// the exact runtime shapes useEcosystem and the audit cache expect. Any shape
// mismatch (stale snapshot vs newer code) yields null so it can never crash.

const pk = (s: string) => new PublicKey(s);
const bn = (s: string) => new BN(s);

interface RawDecoded {
  pubkey: string;
  account: Record<string, unknown>;
}

interface RawSnapshot {
  generatedAt: string;
  campaignsAvailable: boolean;
  headSignature: string | null;
  treasuries: RawDecoded[];
  compartments: RawDecoded[];
  reputations: RawDecoded[];
  policies: RawDecoded[];
  campaigns: RawDecoded[];
  clips: RawDecoded[];
  cosigners: RawDecoded[];
  auditEvents: {
    sig: string;
    agent: string;
    compartment: string;
    destination: string;
    amount: string;
    blocked: boolean;
    reason: number;
    timestamp: string;
  }[];
}

function map<T>(
  rows: RawDecoded[],
  fn: (a: Record<string, unknown>) => T,
): Decoded<T>[] {
  return rows.map((r) => ({ pubkey: pk(r.pubkey), account: fn(r.account) }));
}

function build(): {
  ecosystem: EcosystemData;
  audit: { events: AuditEntry[]; head: string | null };
  generatedAt: string;
} | null {
  try {
    const raw = rawSnapshot as unknown as RawSnapshot;
    const ecosystem: EcosystemData = {
      campaignsAvailable: raw.campaignsAvailable,
      treasuries: map<TreasuryAccount>(raw.treasuries, (a) => ({
        authority: pk(a.authority as string),
        mint: pk(a.mint as string),
        totalDeposited: bn(a.totalDeposited as string),
        totalAllocated: bn(a.totalAllocated as string),
        compartmentCount: a.compartmentCount as number,
        bump: a.bump as number,
      })),
      compartments: map<CompartmentAccount>(raw.compartments, (a) => ({
        treasury: pk(a.treasury as string),
        agentAuthority: pk(a.agentAuthority as string),
        mint: pk(a.mint as string),
        totalFunded: bn(a.totalFunded as string),
        createdAt: bn(a.createdAt as string),
        bump: a.bump as number,
      })),
      reputations: map<ReputationAccount>(raw.reputations, (a) => ({
        agentAuthority: pk(a.agentAuthority as string),
        totalSettled: bn(a.totalSettled as string),
        spendCount: bn(a.spendCount as string),
        violationsBlocked: bn(a.violationsBlocked as string),
        firstSeen: bn(a.firstSeen as string),
        lastActivity: bn(a.lastActivity as string),
        schemaVersion: a.schemaVersion as number,
        bump: a.bump as number,
      })),
      policies: map<PolicyAccount>(raw.policies, (a) => ({
        compartment: pk(a.compartment as string),
        authority: pk(a.authority as string),
        humanCosigner: pk(a.humanCosigner as string),
        spendCapPerPeriod: bn(a.spendCapPerPeriod as string),
        periodDuration: bn(a.periodDuration as string),
        windowStart: bn(a.windowStart as string),
        spentInWindow: bn(a.spentInWindow as string),
        maxAmountPerTx: bn(a.maxAmountPerTx as string),
        approvalThreshold: bn(a.approvalThreshold as string),
        allowlist: (a.allowlist as string[]).map(pk),
        allowlistEnabled: a.allowlistEnabled as boolean,
        bump: a.bump as number,
      })),
      campaigns: map<CampaignAccount>(raw.campaigns, (a) => ({
        sponsorAuthority: pk(a.sponsorAuthority as string),
        mint: pk(a.mint as string),
        campaignId: bn(a.campaignId as string),
        name: a.name as number[],
        sponsoredDestinations: (a.sponsoredDestinations as string[]).map(pk),
        rebateBps: a.rebateBps as number,
        maxRebatePerCompartment: bn(a.maxRebatePerCompartment as string),
        endTime: bn(a.endTime as string),
        status: a.status as number,
        totalFunded: bn(a.totalFunded as string),
        totalRebated: bn(a.totalRebated as string),
        clipCount: a.clipCount as number,
        bump: a.bump as number,
      })),
      clips: map<CouponClipAccount>(raw.clips, (a) => ({
        campaign: pk(a.campaign as string),
        compartment: pk(a.compartment as string),
        rebateClaimed: bn(a.rebateClaimed as string),
        spendVolume: bn(a.spendVolume as string),
        enrolledAt: bn(a.enrolledAt as string),
        bump: a.bump as number,
      })),
      cosigners: map<CosignerListingAccount>(raw.cosigners, (a) => ({
        authority: pk(a.authority as string),
        feePerApproval: bn(a.feePerApproval as string),
        active: a.active as boolean,
        approvalsCount: bn(a.approvalsCount as string),
        totalVolumeCosigned: bn(a.totalVolumeCosigned as string),
        registeredAt: bn(a.registeredAt as string),
        bump: a.bump as number,
      })),
    };

    const events: AuditEntry[] = raw.auditEvents.map((e) => ({
      sig: e.sig,
      agent: e.agent,
      compartment: e.compartment,
      destination: e.destination,
      amount: bn(e.amount),
      blocked: e.blocked,
      reason: e.reason,
      timestamp: bn(e.timestamp),
    }));

    return {
      ecosystem,
      audit: { events, head: raw.headSignature },
      generatedAt: raw.generatedAt,
    };
  } catch {
    return null;
  }
}

const parsed = build();

export const ECOSYSTEM_SNAPSHOT: EcosystemData | null =
  parsed?.ecosystem ?? null;
export const AUDIT_SNAPSHOT: {
  events: AuditEntry[];
  head: string | null;
} | null = parsed?.audit ?? null;
export const SNAPSHOT_GENERATED_AT: string | null = parsed?.generatedAt ?? null;
