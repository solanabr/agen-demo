import { useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useReadOnlyProgram } from "../hooks/useProgram";
import { treasuryPda, policyPda, reputationPda } from "../lib/pda";
import {
  formatTokenAmount,
  formatDuration,
  formatTimestamp,
  truncate,
} from "../lib/format";
import { Addr } from "./Addr";
import { useT } from "../i18n";
import type {
  TreasuryAccount,
  CompartmentAccount,
  PolicyAccount,
  PendingSpendAccount,
  ReputationAccount,
} from "../lib/types";

const POLL_MS = 20_000;

export function LiveReadsPanel() {
  const program = useReadOnlyProgram();
  const { publicKey } = useWallet();
  const { t } = useT();

  const [orgAuthority, setOrgAuthority] = useState("");
  const [treasury, setTreasury] = useState<TreasuryAccount | null>(null);
  const [treasuryAddr, setTreasuryAddr] = useState<string | null>(null);
  const [compartments, setCompartments] = useState<
    { pubkey: PublicKey; account: CompartmentAccount }[]
  >([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [policy, setPolicy] = useState<PolicyAccount | null>(null);
  const [pending, setPending] = useState<
    { pubkey: PublicKey; account: PendingSpendAccount }[]
  >([]);
  const [repAgent, setRepAgent] = useState("");
  const [reputation, setReputation] = useState<ReputationAccount | null>(null);
  const [repError, setRepError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (publicKey && !orgAuthority) setOrgAuthority(publicKey.toBase58());
  }, [publicKey, orgAuthority]);

  const refresh = useCallback(async () => {
    if (!orgAuthority) return;
    setBusy(true);
    try {
      const orgPk = new PublicKey(orgAuthority);
      const [treasuryPk] = treasuryPda(orgPk);
      setTreasuryAddr(treasuryPk.toBase58());

      try {
        const t = await program.account.treasury.fetch(treasuryPk);
        setTreasury(t as unknown as TreasuryAccount);
      } catch {
        setTreasury(null);
      }

      const all = await program.account.agentCompartment.all([
        { memcmp: { offset: 8, bytes: treasuryPk.toBase58() } },
      ]);
      setCompartments(
        all.map((a) => ({
          pubkey: a.publicKey,
          account: a.account as unknown as CompartmentAccount,
        })),
      );
    } catch {
      // invalid pubkey typed mid-edit — ignore until valid
    } finally {
      setBusy(false);
    }
  }, [orgAuthority, program]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (!selected) {
      setPolicy(null);
      setPending([]);
      return;
    }
    const compartmentPk = new PublicKey(selected);
    (async () => {
      const [policyPk] = policyPda(compartmentPk);
      try {
        const p = await program.account.policy.fetch(policyPk);
        setPolicy(p as unknown as PolicyAccount);
      } catch {
        setPolicy(null);
      }
      const all = await program.account.pendingSpend.all([
        { memcmp: { offset: 8, bytes: compartmentPk.toBase58() } },
      ]);
      setPending(
        all.map((a) => ({
          pubkey: a.publicKey,
          account: a.account as unknown as PendingSpendAccount,
        })),
      );
    })();
  }, [selected, program]);

  const lookupReputation = async () => {
    setRepError(null);
    setReputation(null);
    try {
      const [repPk] = reputationPda(new PublicKey(repAgent));
      const r = await program.account.reputationRecord.fetch(repPk);
      setReputation(r as unknown as ReputationAccount);
    } catch (e) {
      setRepError(
        e instanceof Error
          ? e.message
          : t("Not found — agent may not be registered."),
      );
    }
  };

  return (
    <div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <div style={{ flex: 1 }}>
            <h3>{t("Treasury")}</h3>
            <p className="card-desc">
              {t("Org authority (connected wallet by default).")}
            </p>
          </div>
          <button
            className="btn secondary small"
            onClick={refresh}
            disabled={busy}
          >
            {busy ? "…" : t("Refresh")}
          </button>
        </div>
        <div className="field">
          <label>{t("Org authority pubkey")}</label>
          <input
            value={orgAuthority}
            onChange={(e) => setOrgAuthority(e.target.value)}
          />
        </div>
        {treasuryAddr && (
          <div className="pill" style={{ marginBottom: 8 }}>
            {t("treasury pda")} <Addr value={treasuryAddr} />
          </div>
        )}
        {treasury ? (
          <table>
            <tbody>
              <tr>
                <th>{t("mint")}</th>
                <td>
                  <Addr value={treasury.mint.toBase58()} />
                </td>
              </tr>
              <tr>
                <th>{t("total deposited")}</th>
                <td className="tnum">
                  {formatTokenAmount(
                    BigInt(treasury.totalDeposited.toString()),
                  )}
                </td>
              </tr>
              <tr>
                <th>{t("total allocated")}</th>
                <td className="tnum">
                  {formatTokenAmount(
                    BigInt(treasury.totalAllocated.toString()),
                  )}
                </td>
              </tr>
              <tr>
                <th>{t("compartments")}</th>
                <td className="tnum">{treasury.compartmentCount}</td>
              </tr>
            </tbody>
          </table>
        ) : (
          <div className="muted" style={{ fontSize: 12 }}>
            {t("No treasury found for this org authority yet.")}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <h3>{t("Compartments")}</h3>
        <p className="card-desc">
          {t("Click a row to inspect its policy + pending spends below.")}
        </p>
        {compartments.length === 0 ? (
          <div className="muted" style={{ fontSize: 12 }}>
            {t("No compartments found.")}
          </div>
        ) : (
          <div className="scroll-y">
            <table>
              <thead>
                <tr>
                  <th>{t("agent")}</th>
                  <th>{t("total funded")}</th>
                  <th>{t("created")}</th>
                </tr>
              </thead>
              <tbody>
                {compartments.map(({ pubkey, account }) => (
                  <tr
                    key={pubkey.toBase58()}
                    onClick={() => setSelected(pubkey.toBase58())}
                    style={{
                      cursor: "pointer",
                      background:
                        selected === pubkey.toBase58()
                          ? "rgba(20,241,149,0.06)"
                          : undefined,
                    }}
                  >
                    <td>{truncate(account.agentAuthority.toBase58(), 5)}</td>
                    <td className="tnum">
                      {formatTokenAmount(
                        BigInt(account.totalFunded.toString()),
                      )}
                    </td>
                    <td>{formatTimestamp(account.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="card" style={{ marginBottom: 12 }}>
          <h3>{t("Policy — {id}", { id: truncate(selected, 5) })}</h3>
          {policy ? (
            <>
              <table>
                <tbody>
                  <tr>
                    <th>{t("spent / cap (window)")}</th>
                    <td className="tnum">
                      {formatTokenAmount(
                        BigInt(policy.spentInWindow.toString()),
                      )}{" "}
                      /{" "}
                      {formatTokenAmount(
                        BigInt(policy.spendCapPerPeriod.toString()),
                      )}
                    </td>
                  </tr>
                  <tr>
                    <th>{t("period")}</th>
                    <td>{formatDuration(policy.periodDuration.toNumber())}</td>
                  </tr>
                  <tr>
                    <th>{t("window start")}</th>
                    <td>{formatTimestamp(policy.windowStart)}</td>
                  </tr>
                  <tr>
                    <th>{t("max / tx")}</th>
                    <td className="tnum">
                      {formatTokenAmount(
                        BigInt(policy.maxAmountPerTx.toString()),
                      )}
                    </td>
                  </tr>
                  <tr>
                    <th>{t("approval threshold")}</th>
                    <td className="tnum">
                      {formatTokenAmount(
                        BigInt(policy.approvalThreshold.toString()),
                      )}
                    </td>
                  </tr>
                  <tr>
                    <th>{t("human co-signer")}</th>
                    <td>
                      <Addr value={policy.humanCosigner.toBase58()} />
                    </td>
                  </tr>
                  <tr>
                    <th>{t("allowlist")}</th>
                    <td>
                      <span
                        className={`pill ${policy.allowlistEnabled ? "good" : ""}`}
                      >
                        {policy.allowlistEnabled
                          ? t("enforced")
                          : t("disabled")}
                      </span>{" "}
                      {t("{n} entries", { n: policy.allowlist.length })}
                    </td>
                  </tr>
                </tbody>
              </table>
              {policy.allowlist.length > 0 && (
                <div
                  style={{
                    marginTop: 8,
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 6,
                  }}
                >
                  {policy.allowlist.map((a) => (
                    <span className="pill" key={a.toBase58()}>
                      <Addr value={a.toBase58()} />
                    </span>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="muted" style={{ fontSize: 12 }}>
              No policy found.
            </div>
          )}

          <h3 style={{ marginTop: 16 }}>{t("Pending spends")}</h3>
          {pending.length === 0 ? (
            <div className="muted" style={{ fontSize: 12 }}>
              {t("None pending.")}
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>{t("nonce")}</th>
                  <th>{t("amount")}</th>
                  <th>{t("destination")}</th>
                  <th>{t("expires")}</th>
                </tr>
              </thead>
              <tbody>
                {pending.map(({ pubkey, account }) => (
                  <tr key={pubkey.toBase58()}>
                    <td>{account.nonce.toString()}</td>
                    <td className="tnum">
                      {formatTokenAmount(BigInt(account.amount.toString()))}
                    </td>
                    <td>
                      <Addr value={account.destinationOwner.toBase58()} />
                    </td>
                    <td>{formatTimestamp(account.expiresAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className="card">
        <h3>{t("Reputation lookup")}</h3>
        <p className="card-desc">
          {t("Global, portable per-agent record — not org-scoped.")}
        </p>
        <div className="row">
          <input
            value={repAgent}
            onChange={(e) => setRepAgent(e.target.value)}
            placeholder={t("agent authority pubkey")}
          />
          <button
            className="btn secondary"
            onClick={lookupReputation}
            disabled={!repAgent}
          >
            {t("Look up")}
          </button>
        </div>
        {repError && (
          <div className="result-box err" style={{ marginTop: 8 }}>
            {repError}
          </div>
        )}
        {reputation && (
          <table style={{ marginTop: 8 }}>
            <tbody>
              <tr>
                <th>{t("total settled")}</th>
                <td className="tnum">
                  {formatTokenAmount(
                    BigInt(reputation.totalSettled.toString()),
                  )}
                </td>
              </tr>
              <tr>
                <th>{t("spend count")}</th>
                <td className="tnum">{reputation.spendCount.toString()}</td>
              </tr>
              <tr>
                <th>{t("violations blocked")}</th>
                <td className="tnum">
                  {reputation.violationsBlocked.toString()}
                </td>
              </tr>
              <tr>
                <th>{t("first seen")}</th>
                <td>{formatTimestamp(reputation.firstSeen)}</td>
              </tr>
              <tr>
                <th>{t("last activity")}</th>
                <td>{formatTimestamp(reputation.lastActivity)}</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
