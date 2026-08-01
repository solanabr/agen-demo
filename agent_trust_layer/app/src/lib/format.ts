import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import { TOKEN_DECIMALS } from "./constants";
import type { TranslateFn } from "../i18n";

export function truncate(addr: string | PublicKey, chars = 4): string {
  const s = typeof addr === "string" ? addr : addr.toBase58();
  if (s.length <= chars * 2 + 1) return s;
  return `${s.slice(0, chars)}…${s.slice(-chars)}`;
}

export function copyToClipboard(text: string): void {
  void navigator.clipboard.writeText(text);
}

export function toBaseUnits(human: string | number): bigint {
  const n = typeof human === "string" ? human.trim() : String(human);
  if (n === "" || Number.isNaN(Number(n))) return 0n;
  const [whole, frac = ""] = n.split(".");
  const fracPadded = (frac + "0".repeat(TOKEN_DECIMALS)).slice(
    0,
    TOKEN_DECIMALS,
  );
  const wholeSafe = whole === "" || whole === "-" ? "0" : whole;
  const sign = wholeSafe.startsWith("-") ? -1n : 1n;
  const digits = wholeSafe.replace("-", "") + fracPadded;
  return sign * BigInt(digits === "" ? "0" : digits);
}

export function fromBaseUnits(
  amount: bigint | BN | number,
  decimals = TOKEN_DECIMALS,
): string {
  const big = typeof amount === "bigint" ? amount : BigInt(amount.toString());
  const neg = big < 0n;
  const abs = neg ? -big : big;
  const divisor = 10n ** BigInt(decimals);
  const whole = abs / divisor;
  const frac = (abs % divisor)
    .toString()
    .padStart(decimals, "0")
    .replace(/0+$/, "");
  const out = frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
  return neg ? `-${out}` : out;
}

export function formatTokenAmount(
  amount: bigint | BN | number,
  decimals = TOKEN_DECIMALS,
): string {
  const raw = fromBaseUnits(amount, decimals);
  const [whole, frac] = raw.split(".");
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac ? `${withCommas}.${frac}` : withCommas;
}

export function formatDuration(secs: number): string {
  if (secs <= 0) return "0s";
  const units: [string, number][] = [
    ["d", 86400],
    ["h", 3600],
    ["m", 60],
    ["s", 1],
  ];
  const parts: string[] = [];
  let remaining = secs;
  for (const [label, size] of units) {
    if (remaining >= size) {
      const v = Math.floor(remaining / size);
      parts.push(`${v}${label}`);
      remaining -= v * size;
    }
  }
  return parts.slice(0, 2).join(" ") || "0s";
}

export function formatTimestamp(unixSecs: number | BN): string {
  const n = typeof unixSecs === "number" ? unixSecs : unixSecs.toNumber();
  if (n === 0) return "—";
  return new Date(n * 1000).toLocaleString();
}

export function relativeTime(iso: string, t?: TranslateFn): string {
  const tr: TranslateFn = t ?? ((en) => en);
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return tr("recently");
  const secs = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (secs < 60) return tr("just now");
  const mins = Math.round(secs / 60);
  if (mins < 60) return tr("{n}m ago", { n: mins });
  const hours = Math.round(mins / 60);
  if (hours < 24) return tr("{n}h ago", { n: hours });
  return tr("{n}d ago", { n: Math.round(hours / 24) });
}

const ANCHOR_ERROR_RE =
  /Error Code: (\w+)\. Error Number: (\d+)\. Error Message: ([^.]+)\./;
const CUSTOM_ERROR_RE = /custom program error: (0x[0-9a-fA-F]+)/;

const ERROR_MESSAGES: Record<number, string> = {
  6000: "Arithmetic overflow",
  6001: "Amount must be greater than zero",
  6002: "Source and destination token accounts must differ",
  6003: "Amount exceeds the approval threshold — use the human-approval flow (request_human_approval)",
  6004: "Amount is at or below the approval threshold — use agent_spend directly",
  6005: "Pending approval has expired",
  6006: "Allowlist exceeds the maximum number of entries (10)",
  6007: "Period duration must be greater than zero",
  6008: "Signer is not authorized for this action",
  6009: "Policy does not belong to the provided compartment",
};

export function decodeAnchorError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);

  const anchorMatch = ANCHOR_ERROR_RE.exec(message);
  if (anchorMatch) {
    return `${anchorMatch[1]} — ${anchorMatch[3].trim()}`;
  }

  const customMatch = CUSTOM_ERROR_RE.exec(message);
  if (customMatch) {
    const code = parseInt(customMatch[1], 16);
    const known = ERROR_MESSAGES[code];
    return known
      ? `[${code}] ${known}`
      : `Custom program error ${customMatch[1]} (${code})`;
  }

  if (message.includes("User rejected"))
    return "Transaction rejected in wallet.";
  if (
    message.includes("insufficient lamports") ||
    message.includes("Insufficient funds")
  ) {
    return "Insufficient SOL for fees/rent.";
  }
  if (message.includes("blockhash")) return "Transaction expired — try again.";
  if (
    message.toLowerCase().includes("account not found") ||
    message.includes("does not exist")
  ) {
    return "Account not found — has the prerequisite instruction run yet (e.g. register_agent, initialize_treasury)?";
  }

  return message.length > 300 ? `${message.slice(0, 300)}…` : message;
}

export const REASON_LABELS: Record<number, string> = {
  0: "OK",
  1: "MAX_PER_TX",
  2: "CAP_EXCEEDED",
  3: "NOT_ALLOWLISTED",
};
