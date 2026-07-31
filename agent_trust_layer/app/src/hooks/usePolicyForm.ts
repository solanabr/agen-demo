import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import { toBaseUnits } from "../lib/format";

export interface PolicyArgs {
  spendCapPerPeriod: BN;
  periodDuration: BN;
  maxAmountPerTx: BN;
  approvalThreshold: BN;
  humanCosigner: PublicKey;
  allowlist: PublicKey[];
  allowlistEnabled: boolean;
}

export function usePolicyForm(defaultCosigner: string) {
  const [spendCapPerPeriod, setSpendCapPerPeriod] = useState("1000");
  const [periodDuration, setPeriodDuration] = useState("86400");
  const [maxAmountPerTx, setMaxAmountPerTx] = useState("100");
  const [approvalThreshold, setApprovalThreshold] = useState("250");
  const [humanCosigner, setHumanCosigner] = useState(defaultCosigner);
  const [allowlist, setAllowlist] = useState("");
  const [allowlistEnabled, setAllowlistEnabled] = useState(false);

  const toArgs = (): PolicyArgs => ({
    spendCapPerPeriod: new BN(toBaseUnits(spendCapPerPeriod).toString()),
    periodDuration: new BN(periodDuration || "0"),
    maxAmountPerTx: new BN(toBaseUnits(maxAmountPerTx).toString()),
    approvalThreshold: new BN(toBaseUnits(approvalThreshold).toString()),
    humanCosigner: new PublicKey(humanCosigner),
    allowlist: allowlist
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => new PublicKey(s)),
    allowlistEnabled,
  });

  return {
    spendCapPerPeriod,
    setSpendCapPerPeriod,
    periodDuration,
    setPeriodDuration,
    maxAmountPerTx,
    setMaxAmountPerTx,
    approvalThreshold,
    setApprovalThreshold,
    humanCosigner,
    setHumanCosigner,
    allowlist,
    setAllowlist,
    allowlistEnabled,
    setAllowlistEnabled,
    toArgs,
  };
}
