import { useEffect, useState, useCallback } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { Addr } from "./Addr";
// Loaded with the lazy WalletBar chunk (not the landing bundle). WalletBar is
// Suspense-gated, so its render is deferred until this CSS is applied — no
// flash-of-unstyled button/modal.
import "@solana/wallet-adapter-react-ui/styles.css";

export function WalletBar() {
  const { connection } = useConnection();
  const { publicKey, connected } = useWallet();
  const [balance, setBalance] = useState<number | null>(null);

  const refresh = useCallback(() => {
    if (!publicKey) {
      setBalance(null);
      return;
    }
    connection
      .getBalance(publicKey)
      .then((lamports) => setBalance(lamports / LAMPORTS_PER_SOL))
      .catch(() => setBalance(null));
  }, [connection, publicKey]);

  useEffect(() => {
    refresh();
    if (!publicKey) return;
    const id = setInterval(refresh, 20_000);
    return () => clearInterval(id);
  }, [refresh, publicKey]);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      {connected && publicKey && (
        <div
          className="mono tnum"
          style={{ fontSize: 12, color: "var(--muted)" }}
        >
          <Addr value={publicKey.toBase58()} chars={5} />
          <span style={{ marginLeft: 10 }}>
            {balance === null ? "…" : balance.toFixed(3)} SOL
          </span>
        </div>
      )}
      <WalletMultiButton />
    </div>
  );
}
