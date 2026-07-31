import { useCallback, useEffect, useState } from "react";
import type { PublicKey } from "@solana/web3.js";
import { useConnection } from "@solana/wallet-adapter-react";
import { useReadOnlyProgram } from "./useProgram";
import { treasuryPda, policyPda, reputationPda, ataFor } from "../lib/pda";
import type {
  TreasuryAccount,
  CompartmentAccount,
  PolicyAccount,
  PendingSpendAccount,
  ReputationAccount,
} from "../lib/types";

const POLL_MS = 15_000;

/** Shared polling read-hooks, reused by both the Studio and Advanced views so
 * on-chain fetch logic (PDAs, account decoding) lives in exactly one place. */

export function useTreasury(orgAuthority: PublicKey | null) {
  const program = useReadOnlyProgram();
  const [treasury, setTreasury] = useState<TreasuryAccount | null>(null);
  const [treasuryPk, setTreasuryPk] = useState<PublicKey | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!orgAuthority) {
      setTreasury(null);
      setTreasuryPk(null);
      return;
    }
    setLoading(true);
    const [pk] = treasuryPda(orgAuthority);
    setTreasuryPk(pk);
    try {
      const t = await program.account.treasury.fetch(pk);
      setTreasury(t as unknown as TreasuryAccount);
    } catch {
      setTreasury(null);
    } finally {
      setLoading(false);
    }
  }, [orgAuthority, program]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { treasury, treasuryPk, loading, refresh };
}

export function useTokenBalance(ata: PublicKey | null) {
  const { connection } = useConnection();
  const [balance, setBalance] = useState<bigint | null>(null);

  const refresh = useCallback(async () => {
    if (!ata) {
      setBalance(null);
      return;
    }
    try {
      const info = await connection.getTokenAccountBalance(ata);
      setBalance(BigInt(info.value.amount));
    } catch {
      setBalance(null);
    }
  }, [ata, connection]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { balance, refresh };
}

export function useCompartments(treasuryPk: PublicKey | null) {
  const program = useReadOnlyProgram();
  const [compartments, setCompartments] = useState<
    { pubkey: PublicKey; account: CompartmentAccount }[]
  >([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!treasuryPk) {
      setCompartments([]);
      return;
    }
    setLoading(true);
    try {
      const all = await program.account.agentCompartment.all([
        { memcmp: { offset: 8, bytes: treasuryPk.toBase58() } },
      ]);
      setCompartments(
        all.map((a) => ({
          pubkey: a.publicKey,
          account: a.account as unknown as CompartmentAccount,
        })),
      );
    } catch {
      setCompartments([]);
    } finally {
      setLoading(false);
    }
  }, [treasuryPk, program]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { compartments, loading, refresh };
}

export function useCompartment(compartmentPk: PublicKey | null) {
  const program = useReadOnlyProgram();
  const [account, setAccount] = useState<CompartmentAccount | null>(null);

  const refresh = useCallback(async () => {
    if (!compartmentPk) {
      setAccount(null);
      return;
    }
    try {
      const c = await program.account.agentCompartment.fetch(compartmentPk);
      setAccount(c as unknown as CompartmentAccount);
    } catch {
      setAccount(null);
    }
  }, [compartmentPk, program]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { account, refresh };
}

export function usePolicy(compartmentPk: PublicKey | null) {
  const program = useReadOnlyProgram();
  const [policy, setPolicy] = useState<PolicyAccount | null>(null);
  const [policyPk, setPolicyPk] = useState<PublicKey | null>(null);

  const refresh = useCallback(async () => {
    if (!compartmentPk) {
      setPolicy(null);
      setPolicyPk(null);
      return;
    }
    const [pk] = policyPda(compartmentPk);
    setPolicyPk(pk);
    try {
      const p = await program.account.policy.fetch(pk);
      setPolicy(p as unknown as PolicyAccount);
    } catch {
      setPolicy(null);
    }
  }, [compartmentPk, program]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { policy, policyPk, refresh };
}

export function usePendingForCompartment(compartmentPk: PublicKey | null) {
  const program = useReadOnlyProgram();
  const [pending, setPending] = useState<
    { pubkey: PublicKey; account: PendingSpendAccount }[]
  >([]);

  const refresh = useCallback(async () => {
    if (!compartmentPk) {
      setPending([]);
      return;
    }
    try {
      const all = await program.account.pendingSpend.all([
        { memcmp: { offset: 8, bytes: compartmentPk.toBase58() } },
      ]);
      setPending(
        all.map((a) => ({
          pubkey: a.publicKey,
          account: a.account as unknown as PendingSpendAccount,
        })),
      );
    } catch {
      setPending([]);
    }
  }, [compartmentPk, program]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { pending, refresh };
}

/** Aggregates pending spends across every compartment under a treasury — the approvals inbox. */
export function usePendingForOrg(
  compartments: { pubkey: PublicKey; account: CompartmentAccount }[],
) {
  const program = useReadOnlyProgram();
  const [pending, setPending] = useState<
    { pubkey: PublicKey; account: PendingSpendAccount }[]
  >([]);
  const [loading, setLoading] = useState(false);

  const key = compartments.map((c) => c.pubkey.toBase58()).join(",");

  const refresh = useCallback(async () => {
    if (compartments.length === 0) {
      setPending([]);
      return;
    }
    setLoading(true);
    try {
      const lists = await Promise.all(
        compartments.map((c) =>
          program.account.pendingSpend.all([
            { memcmp: { offset: 8, bytes: c.pubkey.toBase58() } },
          ]),
        ),
      );
      setPending(
        lists.flat().map((a) => ({
          pubkey: a.publicKey,
          account: a.account as unknown as PendingSpendAccount,
        })),
      );
    } catch {
      setPending([]);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, program]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { pending, loading, refresh };
}

/** Sums spent_in_window across every agent's policy — the org's "spent this period" tile. */
export function useAggregatedSpend(
  compartments: { pubkey: PublicKey; account: CompartmentAccount }[],
) {
  const program = useReadOnlyProgram();
  const [total, setTotal] = useState<bigint>(0n);
  const key = compartments.map((c) => c.pubkey.toBase58()).join(",");

  const refresh = useCallback(async () => {
    if (compartments.length === 0) {
      setTotal(0n);
      return;
    }
    try {
      const policyPks = compartments.map((c) => policyPda(c.pubkey)[0]);
      const policies = await program.account.policy.fetchMultiple(policyPks);
      const sum = policies.reduce<bigint>((acc, p) => {
        if (!p) return acc;
        return (
          acc + BigInt((p as unknown as PolicyAccount).spentInWindow.toString())
        );
      }, 0n);
      setTotal(sum);
    } catch {
      setTotal(0n);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, program]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { total, refresh };
}

export function useReputation(agentAuthority: PublicKey | null) {
  const program = useReadOnlyProgram();
  const [reputation, setReputation] = useState<ReputationAccount | null>(null);

  const refresh = useCallback(async () => {
    if (!agentAuthority) {
      setReputation(null);
      return;
    }
    const [pk] = reputationPda(agentAuthority);
    try {
      const r = await program.account.reputationRecord.fetch(pk);
      setReputation(r as unknown as ReputationAccount);
    } catch {
      setReputation(null);
    }
  }, [agentAuthority, program]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { reputation, refresh };
}

export function compartmentAtaFor(
  mint: PublicKey,
  compartment: PublicKey,
): PublicKey {
  return ataFor(mint, compartment, true);
}
