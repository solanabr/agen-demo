import type { ReputationAccount } from "./types";
import type { TranslateFn } from "../i18n";

/**
 * Cosmetic 0–100 "trust score" derived from on-chain reputation counters.
 * Not a program concept — purely a friendlier presentation of
 * total_settled / spend_count / violations_blocked for the Studio view.
 */
export function trustScore(rep: ReputationAccount | null): number {
  if (!rep) return 50; // neutral default for a brand-new / unregistered agent
  const spendCount = Number(rep.spendCount.toString());
  const violations = Number(rep.violationsBlocked.toString());

  const experience = Math.min(30, spendCount * 3); // up to +30 for a track record
  const penalty = Math.min(50, violations * 12); // steep penalty for blocked violations
  const score = 60 + experience - penalty;
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function trustLabel(score: number, t: TranslateFn): string {
  if (score >= 85) return t("Excellent");
  if (score >= 65) return t("Good");
  if (score >= 40) return t("Fair");
  return t("Watch closely");
}

export function trustColor(score: number): string {
  if (score >= 65) return "var(--good)";
  if (score >= 40) return "var(--warn)";
  return "var(--crit)";
}
