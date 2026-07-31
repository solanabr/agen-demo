import { copyToClipboard, truncate } from "../../lib/format";

/** Subtle "real address" affordance — friendly UI shows names/avatars; this is the escape hatch. */
export function CopyAddress({ value }: { value: string }) {
  return (
    <button
      type="button"
      onClick={() => copyToClipboard(value)}
      title="Copy address"
      className="mono"
      style={{
        background: "none",
        border: "none",
        color: "var(--muted)",
        fontSize: 10.5,
        cursor: "pointer",
        padding: 0,
      }}
    >
      {truncate(value, 4)} · copy
    </button>
  );
}
