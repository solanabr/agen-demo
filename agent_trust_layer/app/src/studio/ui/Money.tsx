import { formatTokenAmount } from "../../lib/format";
import type BN from "bn.js";

export function Money({
  amount,
  big = false,
}: {
  amount: bigint | BN | number | null | undefined;
  big?: boolean;
}) {
  if (amount === null || amount === undefined) {
    return <span className="muted tnum">— USDC</span>;
  }
  return (
    <span
      className="tnum"
      style={
        big ? { fontSize: 34, fontWeight: 650, letterSpacing: -0.5 } : undefined
      }
    >
      {formatTokenAmount(amount)}{" "}
      <span className="muted" style={{ fontWeight: 400, fontSize: "0.62em" }}>
        USDC
      </span>
    </span>
  );
}
