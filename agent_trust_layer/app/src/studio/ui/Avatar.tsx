import { identityFor } from "../../lib/identity";

export function Avatar({
  pubkey,
  size = 32,
}: {
  pubkey: string;
  size?: number;
}) {
  const { emoji, color } = identityFor(pubkey);
  return (
    <span
      style={{
        width: size,
        height: size,
        minWidth: size,
        borderRadius: "50%",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.52,
        background: `${color}22`,
        border: `1px solid ${color}55`,
      }}
      aria-hidden
    >
      {emoji}
    </span>
  );
}

export function friendlyNameOf(pubkey: string): string {
  return identityFor(pubkey).name;
}
