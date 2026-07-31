import { useEffect, useState } from "react";
import { EventParser, BorshCoder } from "@coral-xyz/anchor";
import { useConnection } from "@solana/wallet-adapter-react";
import type { Connection, PublicKey } from "@solana/web3.js";
import type BN from "bn.js";
import { useReadOnlyProgram } from "./useProgram";
import { IDL } from "../lib/idl";
import { PROGRAM_ID } from "../lib/constants";
import { AUDIT_SNAPSHOT } from "../lib/snapshot";

export interface AuditEntry {
  sig: string;
  agent: string;
  compartment: string;
  destination: string;
  amount: BN;
  blocked: boolean;
  reason: number;
  timestamp: BN;
}

const BACKFILL_LIMIT = 25;
const FETCH_CONCURRENCY = 5;

/** Program-wide cache so the expensive signature backfill runs once and survives
 * remounts (switching Explore↔Simple re-mounts the ActivityFeed). `head` is the
 * newest signature we've decoded — subsequent refreshes only pull signatures
 * newer than it, so a return visit costs a single getSignaturesForAddress call
 * instead of re-downloading every transaction. */
const cache: {
  events: AuditEntry[];
  seen: Set<string>;
  head: string | null;
  live: boolean;
  inflight: Promise<void> | null;
} = { events: [], seen: new Set(), head: null, live: false, inflight: null };

// Pre-seed from the baked snapshot so the activity feed is populated on first
// paint. `head` = newest snapshot signature, so the first live refresh only
// pulls signatures newer than the snapshot.
if (AUDIT_SNAPSHOT && AUDIT_SNAPSHOT.events.length > 0) {
  cache.events = AUDIT_SNAPSHOT.events;
  for (const e of AUDIT_SNAPSHOT.events) cache.seen.add(e.sig);
  cache.head = AUDIT_SNAPSHOT.head;
}

const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

type AuditData = {
  agent: PublicKey;
  compartment: PublicKey;
  destination: PublicKey;
  amount: BN;
  blocked: boolean;
  reason: number;
  timestamp: BN;
};

function eventFromData(sig: string, data: AuditData): AuditEntry {
  return {
    sig,
    agent: data.agent.toBase58(),
    compartment: data.compartment.toBase58(),
    destination: data.destination.toBase58(),
    amount: data.amount,
    blocked: data.blocked,
    reason: data.reason,
    timestamp: data.timestamp,
  };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}

async function ingest(
  connection: Connection,
  sigs: { signature: string }[],
): Promise<void> {
  if (sigs.length === 0) return;
  const coder = new BorshCoder(IDL);
  const parser = new EventParser(PROGRAM_ID, coder);
  const txs = await mapWithConcurrency(sigs, FETCH_CONCURRENCY, (s) =>
    connection.getTransaction(s.signature, {
      maxSupportedTransactionVersion: 0,
      commitment: "confirmed",
    }),
  );
  const fresh: AuditEntry[] = [];
  sigs.forEach((s, i) => {
    const logs = txs[i]?.meta?.logMessages;
    if (!logs || cache.seen.has(s.signature)) return;
    for (const evt of parser.parseLogs(logs)) {
      // IDL declares "AuditEvent"; older IDLs surfaced it camelCased.
      if (evt.name.toLowerCase() !== "auditevent") continue;
      fresh.push(eventFromData(s.signature, evt.data as AuditData));
      cache.seen.add(s.signature);
    }
  });
  if (fresh.length > 0) cache.events = [...fresh, ...cache.events];
  cache.head = sigs[0].signature;
}

async function refreshHistory(connection: Connection): Promise<void> {
  try {
    if (cache.head) {
      const newer = await connection.getSignaturesForAddress(PROGRAM_ID, {
        until: cache.head,
        limit: BACKFILL_LIMIT,
      });
      if (newer.length === 0) {
        // Cache hit: nothing new since last visit — no per-tx backfill.
        console.debug(
          `[audit-cache] hit — ${cache.events.length} cached, 0 new`,
        );
        return;
      }
      await ingest(connection, newer);
      return;
    }
    const sigs = await connection.getSignaturesForAddress(PROGRAM_ID, {
      limit: BACKFILL_LIMIT,
    });
    await ingest(connection, sigs);
  } catch {
    // devnet RPC hiccup — live subscription below still populates the cache
  } finally {
    cache.inflight = null;
    emit();
  }
}

/** Shared AuditEvent feed: backfills recent history once, then live-subscribes.
 * Optionally scoped to a single agent (used by the Studio agent-detail page). */
export function useAuditEvents(agentFilter?: string) {
  const { connection } = useConnection();
  const program = useReadOnlyProgram();
  const [events, setEvents] = useState<AuditEntry[]>(cache.events);
  const [live, setLive] = useState(cache.live);

  useEffect(() => {
    const sync = () => {
      setEvents(cache.events);
      setLive(cache.live);
    };
    listeners.add(sync);
    if (!cache.inflight) cache.inflight = refreshHistory(connection);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, [connection]);

  useEffect(() => {
    const id = program.addEventListener(
      "AuditEvent" as Parameters<typeof program.addEventListener>[0],
      (event, _slot, signature) => {
        cache.live = true;
        if (cache.seen.has(signature)) {
          emit();
          return;
        }
        cache.seen.add(signature);
        cache.head = signature;
        cache.events = [
          eventFromData(signature, event as AuditData),
          ...cache.events,
        ];
        emit();
      },
    );
    return () => {
      program.removeEventListener(id).catch(() => {});
    };
  }, [program]);

  const filtered = agentFilter
    ? events.filter((e) => e.agent === agentFilter)
    : events;
  return { events: filtered, live };
}
