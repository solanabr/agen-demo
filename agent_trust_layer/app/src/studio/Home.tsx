import { useMemo } from "react";
import type { PublicKey } from "@solana/web3.js";
import {
  useTreasury,
  useTokenBalance,
  useCompartments,
  usePendingForOrg,
  useAggregatedSpend,
} from "../hooks/useOrgReads";
import { ataFor } from "../lib/pda";
import { Money } from "./ui/Money";
import { AgentCard } from "./AgentCard";
import { useT } from "../i18n";

export function Home({
  orgAuthority,
  onOpenAgent,
  onAddAgent,
  onOpenApprovals,
  onOpenActivity,
}: {
  orgAuthority: PublicKey;
  onOpenAgent: (compartmentPubkey: string) => void;
  onAddAgent: () => void;
  onOpenApprovals: () => void;
  onOpenActivity: () => void;
}) {
  const { t } = useT();
  const { treasury, treasuryPk } = useTreasury(orgAuthority);
  const treasuryAta = useMemo(
    () =>
      treasury && treasuryPk ? ataFor(treasury.mint, treasuryPk, true) : null,
    [treasury, treasuryPk],
  );
  const { balance } = useTokenBalance(treasuryAta);
  const { compartments } = useCompartments(treasuryPk);
  const { pending } = usePendingForOrg(compartments);
  const { total: spentThisPeriod } = useAggregatedSpend(compartments);

  return (
    <div>
      <div
        className="card"
        style={{
          borderRadius: 18,
          padding: "26px 28px",
          marginBottom: 16,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div>
          <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
            {t("Company balance")}
          </div>
          <Money amount={balance} big />
        </div>
        <div style={{ display: "flex", gap: 22 }}>
          <Tile
            label={t("Agents")}
            value={compartments.length}
            onClick={undefined}
          />
          <Tile
            label={t("Needs approval")}
            value={pending.length}
            onClick={onOpenApprovals}
            tone={pending.length > 0 ? "warn" : undefined}
          />
          <Tile
            label={t("Spent this period")}
            value={(Number(spentThisPeriod) / 1e6).toLocaleString()}
            onClick={undefined}
          />
          <Tile
            label={t("Activity")}
            value={t("View")}
            onClick={onOpenActivity}
            isLink
          />
        </div>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <h2 style={{ fontSize: 15, margin: 0, fontWeight: 650 }}>
          {t("Your agents")}
        </h2>
        <button className="btn" onClick={onAddAgent}>
          ＋ {t("Add agent")}
        </button>
      </div>

      {compartments.length === 0 ? (
        <div
          className="card"
          style={{ borderRadius: 16, padding: 28, textAlign: "center" }}
        >
          <div style={{ fontSize: 32, marginBottom: 8 }}>🤖</div>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>
            {t("No agents yet")}
          </div>
          <p className="muted" style={{ fontSize: 13, margin: "0 0 16px" }}>
            {t("Add your first AI agent and give it a spending allowance.")}
          </p>
          <button className="btn" onClick={onAddAgent}>
            ＋ {t("Add agent")}
          </button>
        </div>
      ) : (
        <div className="grid">
          {compartments.map(({ pubkey, account }) => (
            <AgentCard
              key={pubkey.toBase58()}
              compartmentPk={pubkey}
              account={account}
              onOpen={() => onOpenAgent(pubkey.toBase58())}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Tile({
  label,
  value,
  onClick,
  tone,
  isLink,
}: {
  label: string;
  value: number | string;
  onClick?: () => void;
  tone?: "warn";
  isLink?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      style={{
        background: "none",
        border: "none",
        cursor: onClick ? "pointer" : "default",
        textAlign: "left",
        padding: 0,
        fontFamily: "var(--sans)",
      }}
    >
      <div
        className="tnum"
        style={{
          fontSize: isLink ? 16 : 22,
          fontWeight: 650,
          color: tone === "warn" ? "var(--warn)" : "var(--text)",
        }}
      >
        {value}
      </div>
      <div className="muted" style={{ fontSize: 11 }}>
        {label}
      </div>
    </button>
  );
}
