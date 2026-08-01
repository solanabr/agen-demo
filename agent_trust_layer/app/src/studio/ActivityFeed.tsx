import { useAuditEvents } from "../hooks/useAuditEvents";
import { activitySentence, blockedReasonSentence } from "../lib/sentences";
import { friendlyNameOf } from "./ui/Avatar";
import { Avatar } from "./ui/Avatar";
import { getStudioAgent } from "../lib/agentKeys";
import { explorerTx } from "../lib/constants";
import { formatTimestamp } from "../lib/format";
import { useT } from "../i18n";

export function ActivityFeed({
  agentFilter,
  title = "Activity",
}: {
  agentFilter?: string;
  title?: string;
}) {
  const { events, live } = useAuditEvents(agentFilter);
  const { t } = useT();

  return (
    <div className="card" style={{ borderRadius: 16, padding: 20 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 4,
        }}
      >
        <h2 style={{ fontSize: 15, margin: 0, fontWeight: 650 }}>{t(title)}</h2>
        <span className={`pill ${live ? "good" : ""}`}>
          {live ? t("live") : t("connecting…")}
        </span>
      </div>
      <p className="muted" style={{ fontSize: 12.5, margin: "0 0 16px" }}>
        {t("Every payment attempt your agents make, in plain terms.")}
      </p>

      {events.length === 0 ? (
        <div style={{ textAlign: "center", padding: "24px 0" }}>
          <div style={{ fontSize: 26, marginBottom: 6 }}>📭</div>
          <div className="muted" style={{ fontSize: 13 }}>
            {t("No activity yet.")}
          </div>
        </div>
      ) : (
        <div
          className="scroll-y"
          style={{ display: "flex", flexDirection: "column", gap: 10 }}
        >
          {events.map((e, i) => {
            const agentName =
              getStudioAgent(e.agent)?.name ?? friendlyNameOf(e.agent);
            const destName = friendlyNameOf(e.destination);
            return (
              <a
                key={`${e.sig}-${i}`}
                href={explorerTx(e.sig)}
                target="_blank"
                rel="noreferrer"
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "flex-start",
                  padding: "8px 10px",
                  borderRadius: 10,
                  border: "1px solid var(--hairline)",
                  color: "var(--text)",
                }}
              >
                <Avatar pubkey={e.agent} size={28} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, lineHeight: 1.4 }}>
                    {activitySentence(e, agentName, destName, t)}
                  </div>
                  <div
                    className="muted"
                    style={{ fontSize: 10.5, marginTop: 2 }}
                  >
                    {formatTimestamp(e.timestamp)}
                  </div>
                </div>
                <span
                  className={`pill ${e.blocked ? "crit" : "good"}`}
                  style={{ flexShrink: 0 }}
                >
                  {e.blocked ? blockedReasonSentence(e.reason, t) : t("Paid")}
                </span>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
