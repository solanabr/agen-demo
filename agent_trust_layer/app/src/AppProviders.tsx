import { useMemo, type ReactNode } from "react";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { RPC_URL } from "./lib/constants";

export function AppProviders({ children }: { children: ReactNode }) {
  // No explicit adapters: Phantom, Solflare, and other modern wallets register
  // themselves via the Wallet Standard, and skipping the adapter imports keeps
  // @solana/wallet-adapter-wallets out of the landing bundle entirely.
  const wallets = useMemo(() => [], []);

  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
