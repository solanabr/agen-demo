import { useEffect, useRef, useState } from "react";
import { EventParser, BorshCoder } from "@coral-xyz/anchor";
import { useConnection } from "@solana/wallet-adapter-react";
import { useReadOnlyProgram } from "../hooks/useProgram";
import { IDL } from "../lib/idl";
import { PROGRAM_ID, explorerTx } from "../lib/constants";
import {
  formatTokenAmount,
  formatTimestamp,
  truncate,
  REASON_LABELS,
} from "../lib/format";
import { Addr } from "./Addr";
import { useT } from "../i18n";
import type { PublicKey } from "@solana/web3.js";
import type BN from "bn.js";

interface AuditEntry {
  sig: string;
  agent: string;
  compartment: string;
  destination: string;
  amount: BN;
  blocked: boolean;
  reason: number;
  timestamp: BN;
}

const HISTORY_LIMIT = 25;

export function AuditFeed() {
  const { connection } = useConnection();
  const program = useReadOnlyProgram();
  const { t } = useT();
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
            seen.current.add(`${s.signature}`);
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

  return (
    <div className="card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h3 style={{ margin: 0 }}>{t("Audit trail")}</h3>
        <span className={`pill ${live ? "good" : ""}`}>
          {live ? t("live") : t("connecting…")}
        </span>
      </div>
      <p className="card-desc">
        {t(
          "Every agent_spend / approve_spend emits an AuditEvent — settled or blocked, with reason. This is the product's core value: a portable, program-enforced record of agent spend behavior.",
        )}
      </p>
      {events.length === 0 ? (
        <div className="muted" style={{ fontSize: 12 }}>
          {t("No audit events yet on this program.")}
        </div>
      ) : (
        <div className="scroll-y">
          <table>
            <thead>
              <tr>
                <th>{t("time")}</th>
                <th>{t("agent")}</th>
                <th>{t("destination")}</th>
                <th>{t("amount")}</th>
                <th>{t("status")}</th>
                <th>{t("tx")}</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e, i) => (
                <tr key={`${e.sig}-${i}`}>
                  <td>{formatTimestamp(e.timestamp)}</td>
                  <td>
                    <Addr value={e.agent} />
                  </td>
                  <td>
                    <Addr value={e.destination} />
                  </td>
                  <td className="tnum">
                    {formatTokenAmount(BigInt(e.amount.toString()))}
                  </td>
                  <td>
                    {e.blocked ? (
                      <span className="pill crit">
                        {t("blocked")} · {REASON_LABELS[e.reason] ?? e.reason}
                      </span>
                    ) : (
                      <span className="pill good">{t("settled")}</span>
                    )}
                  </td>
                  <td>
                    <a
                      href={explorerTx(e.sig)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {truncate(e.sig, 5)}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
