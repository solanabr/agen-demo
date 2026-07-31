import { useCallback, useRef, useState } from "react";
import type { PublicKey } from "@solana/web3.js";
import { useReadOnlyProgram } from "./useProgram";
import { usePolling } from "./usePolling";
import {
  fetchAllCampaigns,
  fetchAllClips,
  fetchAllCosigners,
  hasCampaigns,
  type Decoded,
  type CampaignAccount,
  type CouponClipAccount,
  type CosignerListingAccount,
} from "../lib/campaigns";
import type {
  TreasuryAccount,
  CompartmentAccount,
  PolicyAccount,
  ReputationAccount,
} from "../lib/types";
import { ECOSYSTEM_SNAPSHOT, SNAPSHOT_GENERATED_AT } from "../lib/snapshot";

const POLL_MS = 30_000;

export interface EcosystemData {
  treasuries: Decoded<TreasuryAccount>[];
  compartments: Decoded<CompartmentAccount>[];
  reputations: Decoded<ReputationAccount>[];
  policies: Decoded<PolicyAccount>[];
  campaigns: Decoded<CampaignAccount>[];
  clips: Decoded<CouponClipAccount>[];
  cosigners: Decoded<CosignerListingAccount>[];
  campaignsAvailable: boolean;
}

const EMPTY: EcosystemData = {
  treasuries: [],
  compartments: [],
  reputations: [],
  policies: [],
  campaigns: [],
  clips: [],
  cosigners: [],
  campaignsAvailable: false,
};

/** Single program-wide 30s poll powering every Explorer screen. Seeded with a
 * baked snapshot of the seeded devnet so first paint is instantly alive, then
 * replaced the moment live RPC returns real (non-empty) data. */
export function useEcosystem() {
  const program = useReadOnlyProgram();
  const [data, setData] = useState<EcosystemData>(ECOSYSTEM_SNAPSHOT ?? EMPTY);
  const [loading, setLoading] = useState(ECOSYSTEM_SNAPSHOT === null);
  const [fromSnapshot, setFromSnapshot] = useState(ECOSYSTEM_SNAPSHOT !== null);
  const inFlight = useRef(false);
  const hydrated = useRef(false);

  const refresh = useCallback(async () => {
    // Skip if a previous (possibly slow) refresh is still running so a stalled
    // fetch can't overlap the next poll tick.
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const [treasuries, compartments, reputations, policies] =
        await Promise.all([
          program.account.treasury.all(),
          program.account.agentCompartment.all(),
          program.account.reputationRecord.all(),
          program.account.policy.all(),
        ]);
      const campaignsAvailable = hasCampaigns(program);
      const [campaigns, clips, cosigners] = await Promise.all([
        fetchAllCampaigns(program),
        fetchAllClips(program),
        fetchAllCosigners(program),
      ]);
      const next: EcosystemData = {
        treasuries: treasuries.map((a) => ({
          pubkey: a.publicKey,
          account: a.account as unknown as TreasuryAccount,
        })),
        compartments: compartments.map((a) => ({
          pubkey: a.publicKey,
          account: a.account as unknown as CompartmentAccount,
        })),
        reputations: reputations.map((a) => ({
          pubkey: a.publicKey,
          account: a.account as unknown as ReputationAccount,
        })),
        policies: policies.map((a) => ({
          pubkey: a.publicKey,
          account: a.account as unknown as PolicyAccount,
        })),
        campaigns,
        clips,
        cosigners,
        campaignsAvailable,
      };
      // Don't overwrite the alive-looking snapshot with an empty result (RPC
      // unreachable / cold cluster). Once we've seen real data, trust every
      // later result — including a legitimately empty one.
      const isEmpty =
        next.treasuries.length === 0 &&
        next.compartments.length === 0 &&
        next.reputations.length === 0 &&
        next.campaigns.length === 0 &&
        next.cosigners.length === 0;
      if (!isEmpty || hydrated.current) {
        hydrated.current = true;
        setData(next);
        setFromSnapshot(false);
      }
    } catch (e) {
      // devnet RPC hiccup — keep last good data, next tick retries. debug (not
      // error): quiet in normal use, but still surfaced with verbose logging —
      // a fully silent catch here once hid a broken RPC path for a while.
      console.debug("[explorer] ecosystem refresh failed:", e);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [program]);

  usePolling(refresh, POLL_MS);

  return {
    data,
    loading,
    refresh,
    fromSnapshot,
    generatedAt: SNAPSHOT_GENERATED_AT,
  };
}

export interface EcosystemTotals {
  orgCount: number;
  agentCount: number;
  totalDeposited: bigint;
  totalSettled: bigint;
  violationsBlocked: bigint;
}

export function ecosystemTotals(data: EcosystemData): EcosystemTotals {
  const totalDeposited = data.treasuries.reduce<bigint>(
    (acc, t) => acc + BigInt(t.account.totalDeposited.toString()),
    0n,
  );
  const totalSettled = data.reputations.reduce<bigint>(
    (acc, r) => acc + BigInt(r.account.totalSettled.toString()),
    0n,
  );
  const violationsBlocked = data.reputations.reduce<bigint>(
    (acc, r) => acc + BigInt(r.account.violationsBlocked.toString()),
    0n,
  );
  return {
    orgCount: data.treasuries.length,
    agentCount: data.compartments.length,
    totalDeposited,
    totalSettled,
    violationsBlocked,
  };
}

/** Reputation records sorted by settled volume, highest first. */
export function leaderboard(
  reputations: Decoded<ReputationAccount>[],
): Decoded<ReputationAccount>[] {
  return [...reputations].sort((a, b) => {
    const av = BigInt(a.account.totalSettled.toString());
    const bv = BigInt(b.account.totalSettled.toString());
    return av > bv ? -1 : av < bv ? 1 : 0;
  });
}

export function enrolledCount(
  clips: Decoded<CouponClipAccount>[],
  campaignPk: PublicKey,
): number {
  const target = campaignPk.toBase58();
  return clips.filter((c) => c.account.campaign.toBase58() === target).length;
}
