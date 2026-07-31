export function ProgressBar({
  fraction,
  tone = "good",
}: {
  fraction: number;
  tone?: "good" | "warn" | "crit";
}) {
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
        height: 6,
        borderRadius: 4,
        background: "var(--hairline)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: "100%",
          background: color,
          transition: "width 0.4s ease",
        }}
      />
    </div>
  );
}
