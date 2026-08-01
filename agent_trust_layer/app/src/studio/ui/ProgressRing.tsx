import { useT } from "../../i18n";

export function ProgressRing({
  fraction,
  size = 96,
  tone = "good",
}: {
  fraction: number;
  size?: number;
  tone?: "good" | "warn" | "crit";
}) {
  const { t } = useT();
  const pct = Math.max(0, Math.min(100, fraction * 100));
  const color =
    tone === "crit"
      ? "var(--crit)"
      : tone === "warn"
        ? "var(--warn)"
        : "var(--accent)";
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: `conic-gradient(${color} ${pct * 3.6}deg, var(--hairline) 0deg)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: size - 14,
          height: size - 14,
          borderRadius: "50%",
          background: "var(--surface)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
        }}
      >
        <span className="tnum" style={{ fontSize: 15, fontWeight: 650 }}>
          {Math.round(pct)}%
        </span>
        <span className="muted" style={{ fontSize: 9 }}>
          {t("of daily")}
        </span>
      </div>
    </div>
  );
}
