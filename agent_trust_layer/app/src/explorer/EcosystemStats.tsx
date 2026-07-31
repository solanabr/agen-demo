import { ecosystemTotals, type EcosystemData } from "../hooks/useExplorerReads";
import { Money } from "../studio/ui/Money";
import { ActivityFeed } from "../studio/ActivityFeed";
import { relativeTime } from "../lib/format";

export function EcosystemStats({
  data,
  loading,
  fromSnapshot = false,
  generatedAt = null,
}: {
  data: EcosystemData;
  loading: boolean;
  fromSnapshot?: boolean;
  generatedAt?: string | null;
}) {
  const totals = ecosystemTotals(data);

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
            Total settled across the network
          </div>
          <Money amount={totals.totalSettled} big />
          {fromSnapshot && generatedAt && (
            <div className="muted" style={{ fontSize: 10.5, marginTop: 6 }}>
              snapshot · as of {relativeTime(generatedAt)} · refreshing…
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 22, flexWrap: "wrap" }}>
          <Stat label="Organizations" value={totals.orgCount} />
          <Stat label="Agents" value={totals.agentCount} />
          <Stat
            label="Deposited"
            value={`${(Number(totals.totalDeposited) / 1e6).toLocaleString()}`}
          />
          <Stat
            label="Violations blocked"
            value={Number(totals.violationsBlocked)}
            tone={totals.violationsBlocked > 0n ? "warn" : undefined}
          />
        </div>
      </div>

      {loading && data.treasuries.length === 0 && (
        <div className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
          Loading ecosystem…
        </div>
      )}

      <ActivityFeed title="Recent network activity" />
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone?: "warn";
}) {
  return (
    <div style={{ textAlign: "left" }}>
      <div
        className="tnum"
        style={{
          fontSize: 22,
          fontWeight: 650,
          color: tone === "warn" ? "var(--warn)" : "var(--text)",
        }}
      >
        {value}
      </div>
      <div className="muted" style={{ fontSize: 11 }}>
        {label}
      </div>
    </div>
  );
}
