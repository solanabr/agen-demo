import { useMemo } from "react";
import { AnchorProvider, Program, type Wallet } from "@coral-xyz/anchor";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { IDL } from "../lib/idl";
import type { AgentTrustLayer } from "../idl/agent_trust_layer";

const READONLY_WALLET: Wallet = {
  publicKey: PublicKey.default,
  signTransaction: () => {
    throw new Error("Read-only provider cannot sign — connect a wallet.");
  },
  signAllTransactions: () => {
    throw new Error("Read-only provider cannot sign — connect a wallet.");
  },
} as unknown as Wallet;

/** Returns a live Program instance bound to the connected wallet, or null if disconnected. */
export function useProgram(): Program<AgentTrustLayer> | null {
  const { connection } = useConnection();
  const wallet = useWallet();

  return useMemo(() => {
    if (
      !wallet.publicKey ||
      !wallet.signTransaction ||
      !wallet.signAllTransactions
    ) {
      return null;
    }
    const provider = new AnchorProvider(
      connection,
      wallet as unknown as Wallet,
      { commitment: "confirmed", preflightCommitment: "confirmed" },
    );
    return new Program<AgentTrustLayer>(IDL, provider);
  }, [connection, wallet]);
}

/** Read-only program instance usable without a connected wallet (for background reads). */
export function useReadOnlyProgram(): Program<AgentTrustLayer> {
  const { connection } = useConnection();
  return useMemo(() => {
    const provider = new AnchorProvider(connection, READONLY_WALLET, {
      commitment: "confirmed",
    });
    return new Program<AgentTrustLayer>(IDL, provider);
  }, [connection]);
}
