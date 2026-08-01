import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import BN from "bn.js";
import { useProgram } from "../hooks/useProgram";
import {
  useCompartment,
  usePolicy,
  usePendingForCompartment,
  useReputation,
} from "../hooks/useOrgReads";
import { useMint } from "../context/MintContext";
import {
  runAgentPaymentOrRequestApproval,
  runApproveSpend,
} from "../lib/actions";
import { policyPda } from "../lib/pda";
import {
  toBaseUnits,
  formatTokenAmount,
  formatDuration,
  decodeAnchorError,
} from "../lib/format";
import { getStudioAgent } from "../lib/agentKeys";
import { trustScore, trustLabel, trustColor } from "../lib/trustScore";
import { Avatar, friendlyNameOf } from "./ui/Avatar";
import { CopyAddress } from "./ui/CopyAddress";
import { ProgressRing } from "./ui/ProgressRing";
import { Money } from "./ui/Money";
import { ActivityFeed } from "./ActivityFeed";
import { useT } from "../i18n";

export function AgentDetail({
  compartmentPk,
  onBack,
}: {
  compartmentPk: PublicKey;
  onBack: () => void;
}) {
  const { t } = useT();
  const program = useProgram();
  const { publicKey } = useWallet();
  const { mint } = useMint();
  const { account, refresh: refreshCompartment } =
    useCompartment(compartmentPk);
  const { policy, refresh: refreshPolicy } = usePolicy(compartmentPk);
  const { pending, refresh: refreshPending } =
    usePendingForCompartment(compartmentPk);
  const { reputation } = useReputation(account?.agentAuthority ?? null);

  const [editing, setEditing] = useState(false);
  const [dailyBudget, setDailyBudget] = useState("");
  const [maxPerPayment, setMaxPerPayment] = useState("");
  const [approveOver, setApproveOver] = useState("");
  const [recipients, setRecipients] = useState("");
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [ruleBusy, setRuleBusy] = useState(false);

  const [payRecipient, setPayRecipient] = useState("");
  const [payAmount, setPayAmount] = useState("10");
  const [payBusy, setPayBusy] = useState(false);
  const [payResult, setPayResult] = useState<{
    mode: "paid" | "requested";
    sig: string;
  } | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const [approveBusy, setApproveBusy] = useState<string | null>(null);
  const [approveError, setApproveError] = useState<string | null>(null);

  if (!account) {
    return (
      <div className="card" style={{ padding: 24, borderRadius: 16 }}>
        <button className="btn secondary small" onClick={onBack}>
          ← {t("Back")}
        </button>
        <p className="muted" style={{ marginTop: 12 }}>
          {t("Loading agent…")}
        </p>
      </div>
    );
  }

  const agentPubkey = account.agentAuthority.toBase58();
  const name = getStudioAgent(agentPubkey)?.name ?? friendlyNameOf(agentPubkey);
  const score = trustScore(reputation);

  const spent = policy ? BigInt(policy.spentInWindow.toString()) : 0n;
  const cap = policy ? BigInt(policy.spendCapPerPeriod.toString()) : 1n;
  const fraction = cap > 0n ? Number(spent) / Number(cap) : 0;
  const tone = fraction >= 1 ? "crit" : fraction >= 0.75 ? "warn" : "good";

  const startEditing = () => {
    if (!policy) return;
    setDailyBudget(
      formatTokenAmount(BigInt(policy.spendCapPerPeriod.toString())),
    );
    setMaxPerPayment(
      formatTokenAmount(BigInt(policy.maxAmountPerTx.toString())),
    );
    setApproveOver(
      formatTokenAmount(BigInt(policy.approvalThreshold.toString())),
    );
    setRecipients(policy.allowlist.map((a) => a.toBase58()).join(", "));
    setRuleError(null);
    setEditing(true);
  };

  const saveRules = async () => {
    setRuleError(null);
    setRuleBusy(true);
    try {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const [policyPk] = policyPda(compartmentPk);
      const allowlist = recipients
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => new PublicKey(s));

      await program.methods
        .setPolicy({
          spendCapPerPeriod: new BN(toBaseUnits(dailyBudget).toString()),
          periodDuration: new BN(86_400),
          maxAmountPerTx: new BN(toBaseUnits(maxPerPayment).toString()),
          approvalThreshold: new BN(toBaseUnits(approveOver).toString()),
          humanCosigner: publicKey,
          allowlist,
          allowlistEnabled: allowlist.length > 0,
        })
        .accounts({
          orgAuthority: publicKey,
          compartment: compartmentPk,
          policy: policyPk,
        } as never)
        .rpc();

      setEditing(false);
      refreshPolicy();
    } catch (e) {
      setRuleError(decodeAnchorError(e));
    } finally {
      setRuleBusy(false);
    }
  };

  const makePayment = async () => {
    setPayError(null);
    setPayResult(null);
    if (!payRecipient.trim()) {
      setPayError(t("Enter a recipient wallet address."));
      return;
    }
    setPayBusy(true);
    try {
      if (!program || !publicKey || !mint)
        throw new Error(t("Connect a wallet first."));
      const result = await runAgentPaymentOrRequestApproval(
        program,
        publicKey,
        new PublicKey(mint),
        compartmentPk,
        account,
        new PublicKey(payRecipient.trim()),
        new BN(toBaseUnits(payAmount).toString()),
      );
      setPayResult(result);
      refreshPolicy();
      refreshPending();
    } catch (e) {
      setPayError(decodeAnchorError(e));
    } finally {
      setPayBusy(false);
    }
  };

  const approvePending = async (
    pendingPk: PublicKey,
    destinationOwner: string,
  ) => {
    setApproveError(null);
    setApproveBusy(pendingPk.toBase58());
    try {
      if (!program || !publicKey || !mint)
        throw new Error(t("Connect a wallet first."));
      await runApproveSpend(
        program,
        publicKey,
        new PublicKey(mint),
        compartmentPk,
        account,
        pendingPk,
        new PublicKey(destinationOwner),
      );
      refreshPending();
      refreshCompartment();
    } catch (e) {
      setApproveError(decodeAnchorError(e));
    } finally {
      setApproveBusy(null);
    }
  };

  return (
    <div>
      <button
        className="btn secondary small"
        onClick={onBack}
        style={{ marginBottom: 14 }}
      >
        ← {t("Back")}
      </button>

      <div
        className="card"
        style={{
          borderRadius: 18,
          padding: 24,
          marginBottom: 16,
          display: "flex",
          gap: 20,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <ProgressRing fraction={fraction} tone={tone} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 4,
            }}
          >
            <Avatar pubkey={agentPubkey} size={30} />
            <h2 style={{ margin: 0, fontSize: 19 }}>{name}</h2>
            <CopyAddress value={agentPubkey} />
          </div>
          <div style={{ fontSize: 13 }} className="muted">
            <Money amount={spent} /> {t("spent of")} <Money amount={cap} />{" "}
            {t("daily budget")}
          </div>
          <div
            style={{
              marginTop: 8,
              fontSize: 13,
              fontWeight: 650,
              color: trustColor(score),
            }}
          >
            {t("Trust score")} {score}{" "}
            <span className="muted" style={{ fontWeight: 400, fontSize: 11.5 }}>
              · {trustLabel(score, t)}
            </span>
          </div>
        </div>
      </div>

      <div className="grid" style={{ marginBottom: 16 }}>
        <div className="card" style={{ borderRadius: 16, padding: 20 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 10,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 14 }}>{t("Spending rules")}</h3>
            {!editing && (
              <button
                className="btn secondary small"
                onClick={startEditing}
                disabled={!policy}
              >
                {t("Edit rules")}
              </button>
            )}
          </div>

          {!policy ? (
            <p className="muted" style={{ fontSize: 12.5 }}>
              {t("Loading…")}
            </p>
          ) : !editing ? (
            <ul
              style={{
                margin: 0,
                padding: 0,
                listStyle: "none",
                fontSize: 13,
                lineHeight: 2,
              }}
            >
              <li>
                💰 {t("Daily budget:")}{" "}
                <Money amount={BigInt(policy.spendCapPerPeriod.toString())} />{" "}
                {t("every")} {formatDuration(policy.periodDuration.toNumber())}
              </li>
              <li>
                🔒 {t("Max per payment:")}{" "}
                <Money amount={BigInt(policy.maxAmountPerTx.toString())} />
              </li>
              <li>
                🙋 {t("Needs my approval above:")}{" "}
                <Money amount={BigInt(policy.approvalThreshold.toString())} />
              </li>
              <li>
                📋 {t("Allowed recipients:")}{" "}
                {policy.allowlistEnabled
                  ? t("{n} approved wallet(s)", {
                      n: policy.allowlist.length,
                    })
                  : t("any wallet")}
              </li>
            </ul>
          ) : (
            <div>
              <div className="row">
                <div className="field">
                  <label>{t("Daily budget (USDC)")}</label>
                  <input
                    value={dailyBudget}
                    onChange={(e) => setDailyBudget(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>{t("Max per payment (USDC)")}</label>
                  <input
                    value={maxPerPayment}
                    onChange={(e) => setMaxPerPayment(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label>{t("Require approval above (USDC)")}</label>
                <input
                  value={approveOver}
                  onChange={(e) => setApproveOver(e.target.value)}
                />
              </div>
              <div className="field">
                <label>{t("Allowed recipients (optional)")}</label>
                <input
                  value={recipients}
                  onChange={(e) => setRecipients(e.target.value)}
                  placeholder={t("comma-separated addresses")}
                />
              </div>
              {ruleError && <div className="result-box err">{ruleError}</div>}
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="btn secondary"
                  onClick={() => setEditing(false)}
                  disabled={ruleBusy}
                >
                  {t("Cancel")}
                </button>
                <button
                  className="btn"
                  onClick={saveRules}
                  disabled={ruleBusy}
                  style={{ flex: 1 }}
                >
                  {ruleBusy ? t("Saving…") : t("Save rules")}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="card" style={{ borderRadius: 16, padding: 20 }}>
          <h3 style={{ margin: "0 0 4px", fontSize: 14 }}>
            {t("Make a test payment")}
          </h3>
          <p className="muted" style={{ fontSize: 12, margin: "0 0 12px" }}>
            {t(
              "See the rules in action — a payment within budget goes straight through; a blocked or over-threshold one shows up below and in Activity.",
            )}
          </p>
          <div className="field">
            <label>{t("Recipient wallet")}</label>
            <input
              value={payRecipient}
              onChange={(e) => setPayRecipient(e.target.value)}
              placeholder={t("wallet address")}
            />
          </div>
          <div className="field">
            <label>{t("Amount (USDC)")}</label>
            <input
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
          </div>
          {payError && <div className="result-box err">{payError}</div>}
          {payResult && (
            <div className="result-box ok">
              {payResult.mode === "paid"
                ? t("Payment sent.")
                : t(
                    "Above the approval threshold — sent to your approvals inbox.",
                  )}
            </div>
          )}
          <button
            className="btn"
            onClick={makePayment}
            disabled={payBusy}
            style={{ marginTop: 10 }}
          >
            {payBusy ? t("Sending…") : t("Send payment")}
          </button>
        </div>
      </div>

      {pending.length > 0 && (
        <div
          className="card"
          style={{ borderRadius: 16, padding: 20, marginBottom: 16 }}
        >
          <h3 style={{ margin: "0 0 10px", fontSize: 14 }}>
            {t("Waiting on your approval")}
          </h3>
          {approveError && (
            <div className="result-box err" style={{ marginBottom: 10 }}>
              {approveError}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {pending.map(({ pubkey, account: p }) => (
              <div
                key={pubkey.toBase58()}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 10px",
                  borderRadius: 10,
                  border: "1px solid var(--hairline)",
                }}
              >
                <div style={{ fontSize: 13 }}>
                  {t("Pay")} <Money amount={BigInt(p.amount.toString())} />{" "}
                  {t("to")} {friendlyNameOf(p.destinationOwner.toBase58())}
                </div>
                <button
                  className="btn small"
                  disabled={approveBusy === pubkey.toBase58()}
                  onClick={() =>
                    approvePending(pubkey, p.destinationOwner.toBase58())
                  }
                >
                  {approveBusy === pubkey.toBase58() ? "…" : t("Approve")}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <ActivityFeed agentFilter={agentPubkey} title="Recent activity" />
    </div>
  );
}
