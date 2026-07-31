import type { AuditEntry } from "../hooks/useAuditEvents";
import { formatTokenAmount } from "./format";

/** Plain-language reason for a blocked spend — no program vocabulary. */
export function blockedReasonSentence(reason: number): string {
  switch (reason) {
    case 1:
      return "over the per-payment limit";
    case 2:
      return "over the daily budget";
    case 3:
      return "recipient not on the allowed list";
    default:
      return "blocked by spending rules";
  }
}

export function activitySentence(
  entry: AuditEntry,
  agentName: string,
  destName: string,
): string {
  const amount = formatTokenAmount(BigInt(entry.amount.toString()));
  if (entry.blocked) {
    return `${agentName} tried to pay ${amount} USDC to ${destName} — blocked, ${blockedReasonSentence(entry.reason)}.`;
  }
  return `${agentName} paid ${amount} USDC to ${destName}.`;
}
