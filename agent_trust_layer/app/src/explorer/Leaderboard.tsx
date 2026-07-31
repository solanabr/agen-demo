import { leaderboard, type EcosystemData } from "../hooks/useExplorerReads";
import { Avatar, friendlyNameOf } from "../studio/ui/Avatar";
import { Money } from "../studio/ui/Money";
import { trustScore, trustLabel, trustColor } from "../lib/trustScore";

export function Leaderboard({ data }: { data: EcosystemData }) {
  const ranked = leaderboard(data.reputations);

  return (
    <div className="card" style={{ borderRadius: 16, padding: 20 }}>
      <h2 style={{ fontSize: 15, margin: "0 0 4px", fontWeight: 650 }}>
        Agent leaderboard
      </h2>
      <p className="muted" style={{ fontSize: 12.5, margin: "0 0 16px" }}>
        Every agent on the network, ranked by settled volume.
      </p>

      {ranked.length === 0 ? (
        <div style={{ textAlign: "center", padding: "24px 0" }}>
          <div style={{ fontSize: 26, marginBottom: 6 }}>🏁</div>
          <div className="muted" style={{ fontSize: 13 }}>
            No agents registered yet.
          </div>
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Agent</th>
                <th>Settled</th>
                <th>Spends</th>
                <th>Violations</th>
                <th>Trust</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((r, i) => {
                const key = r.account.agentAuthority.toBase58();
                const score = trustScore(r.account);
                return (
                  <tr key={key}>
                    <td className="muted">{i + 1}</td>
                    <td>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <Avatar pubkey={key} size={22} />
                        {friendlyNameOf(key)}
                      </span>
                    </td>
                    <td className="tnum">
                      <Money amount={r.account.totalSettled} />
                    </td>
                    <td className="tnum">{r.account.spendCount.toString()}</td>
                    <td
                      className="tnum"
                      style={{
                        color:
                          Number(r.account.violationsBlocked.toString()) > 0
                            ? "var(--crit)"
                            : undefined,
                      }}
                    >
                      {r.account.violationsBlocked.toString()}
                    </td>
                    <td>
                      <span
                        className="pill"
                        style={{
                          color: trustColor(score),
                          borderColor: `${trustColor(score)}55`,
                        }}
                      >
                        {score} · {trustLabel(score)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
