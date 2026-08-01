import type { AuditEntry } from "../hooks/useAuditEvents";
import { formatTokenAmount } from "./format";
import type { TranslateFn } from "../i18n";

/** Plain-language reason for a blocked spend — no program vocabulary. */
export function blockedReasonSentence(reason: number, t: TranslateFn): string {
  switch (reason) {
    case 1:
      return t("over the per-payment limit");
    case 2:
      return t("over the daily budget");
    case 3:
      return t("recipient not on the allowed list");
    default:
      return t("blocked by spending rules");
  }
}

export function activitySentence(
  entry: AuditEntry,
  agentName: string,
  destName: string,
  t: TranslateFn,
): string {
  const amount = formatTokenAmount(BigInt(entry.amount.toString()));
  if (entry.blocked) {
    return t(
      "{agent} tried to pay {amount} USDC to {dest} — blocked, {reason}.",
      {
        agent: agentName,
        amount,
        dest: destName,
        reason: blockedReasonSentence(entry.reason, t),
      },
    );
  }
  return t("{agent} paid {amount} USDC to {dest}.", {
    agent: agentName,
    amount,
    dest: destName,
  });
}
