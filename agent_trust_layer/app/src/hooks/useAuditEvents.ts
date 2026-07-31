import { useEffect, useRef, useState } from "react";
import { EventParser, BorshCoder } from "@coral-xyz/anchor";
import { useConnection } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import type BN from "bn.js";
import { useReadOnlyProgram } from "./useProgram";
import { IDL } from "../lib/idl";
import { PROGRAM_ID } from "../lib/constants";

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

const HISTORY_LIMIT = 40;

/** Shared AuditEvent feed: backfills recent history, then live-subscribes.
 * Optionally scoped to a single agent (used by the Studio agent-detail page). */
export function useAuditEvents(agentFilter?: string) {
  const { connection } = useConnection();
  const program = useReadOnlyProgram();
  const [events, setEvents] = useState<AuditEntry[]>([]);
  const [live, setLive] = useState(false);
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sigs = await connection.getSignaturesForAddress(PROGRAM_ID, {
          limit: HISTORY_LIMIT,
        });
        const coder = new BorshCoder(IDL);
        const parser = new EventParser(PROGRAM_ID, coder);
        const parsed: AuditEntry[] = [];

        for (const s of sigs) {
          const tx = await connection.getTransaction(s.signature, {
            maxSupportedTransactionVersion: 0,
            commitment: "confirmed",
          });
          const logs = tx?.meta?.logMessages;
          if (!logs) continue;
          for (const evt of parser.parseLogs(logs)) {
            if (evt.name !== "auditEvent") continue;
            const data = evt.data as {
              agent: PublicKey;
              compartment: PublicKey;
              destination: PublicKey;
              amount: BN;
              blocked: boolean;
              reason: number;
              timestamp: BN;
            };
            parsed.push({
              sig: s.signature,
              agent: data.agent.toBase58(),
              compartment: data.compartment.toBase58(),
              destination: data.destination.toBase58(),
              amount: data.amount,
              blocked: data.blocked,
              reason: data.reason,
              timestamp: data.timestamp,
            });
            seen.current.add(s.signature);
          }
        }
        if (!cancelled) setEvents(parsed);
      } catch {
        // devnet RPC hiccup — live subscription below still works
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [connection]);

  useEffect(() => {
    const id = program.addEventListener(
      "auditEvent",
      (event, _slot, signature) => {
        setLive(true);
        if (seen.current.has(signature)) return;
        seen.current.add(signature);
        const data = event as {
          agent: PublicKey;
          compartment: PublicKey;
          destination: PublicKey;
          amount: BN;
          blocked: boolean;
          reason: number;
          timestamp: BN;
        };
        setEvents((prev) => [
          {
            sig: signature,
            agent: data.agent.toBase58(),
            compartment: data.compartment.toBase58(),
            destination: data.destination.toBase58(),
            amount: data.amount,
            blocked: data.blocked,
            reason: data.reason,
            timestamp: data.timestamp,
          },
          ...prev,
        ]);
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
