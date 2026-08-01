import type { PublicKey } from "@solana/web3.js";
import {
  usePolicy,
  usePendingForCompartment,
  useReputation,
} from "../hooks/useOrgReads";
import { trustScore, trustLabel, trustColor } from "../lib/trustScore";
import { Avatar, friendlyNameOf } from "./ui/Avatar";
import { ProgressBar } from "./ui/ProgressBar";
import { Money } from "./ui/Money";
import { CopyAddress } from "./ui/CopyAddress";
import { getStudioAgent } from "../lib/agentKeys";
import type { CompartmentAccount } from "../lib/types";
import { useT } from "../i18n";

export function AgentCard({
  compartmentPk,
  account,
  onOpen,
}: {
  compartmentPk: PublicKey;
  account: CompartmentAccount;
  onOpen: () => void;
}) {
  const { t } = useT();
  const { policy } = usePolicy(compartmentPk);
  const { pending } = usePendingForCompartment(compartmentPk);
  const { reputation } = useReputation(account.agentAuthority);

  const agentPubkey = account.agentAuthority.toBase58();
  const localName = getStudioAgent(agentPubkey)?.name;
  const name = localName ?? friendlyNameOf(agentPubkey);
  const score = trustScore(reputation);

  const spent = policy ? BigInt(policy.spentInWindow.toString()) : 0n;
  const cap = policy ? BigInt(policy.spendCapPerPeriod.toString()) : 1n;
  const fraction = cap > 0n ? Number(spent) / Number(cap) : 0;
  const tone = fraction >= 1 ? "crit" : fraction >= 0.75 ? "warn" : "good";

  const status =
    pending.length > 0
      ? { label: t("Needs approval"), cls: "warn" }
      : { label: t("Active"), cls: "good" };

  return (
    <button
      type="button"
      onClick={onOpen}
      className="card"
      style={{
        borderRadius: 16,
        padding: 18,
        textAlign: "left",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        gap: 12,
        fontFamily: "var(--sans)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <Avatar pubkey={agentPubkey} size={36} />
          <div>
            <div style={{ fontWeight: 650, fontSize: 14.5 }}>{name}</div>
            <CopyAddress value={agentPubkey} />
          </div>
        </div>
        <span className={`pill ${status.cls}`}>{status.label}</span>
      </div>

      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 11.5,
            marginBottom: 5,
          }}
        >
          <span className="muted">{t("Spent today")}</span>
          <span className="tnum">
            {policy ? (
              <>
                {(Number(spent) / 1e6).toLocaleString()} /{" "}
                {(Number(cap) / 1e6).toLocaleString()} USDC
              </>
            ) : (
              "—"
            )}
          </span>
        </div>
        <ProgressBar fraction={fraction} tone={tone} />
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ fontSize: 11.5 }} className="muted">
          {t("Trust score")}
        </div>
        <div
          style={{ fontSize: 13, fontWeight: 650, color: trustColor(score) }}
        >
          {score}{" "}
          <span className="muted" style={{ fontWeight: 400, fontSize: 11 }}>
            · {trustLabel(score, t)}
          </span>
        </div>
      </div>

      <div className="hairline-top" style={{ paddingTop: 10, fontSize: 11.5 }}>
        <span className="muted">{t("Funded")} </span>
        <Money amount={account.totalFunded} />
      </div>
    </button>
  );
}
