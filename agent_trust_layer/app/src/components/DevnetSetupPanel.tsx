import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { createTestMint, mintMoreTestTokens } from "../lib/testMint";
import { useMint } from "../context/MintContext";
import { useTxRunner } from "../hooks/useTxRunner";
import { TxResult } from "./TxResult";
import { Addr } from "./Addr";

export function DevnetSetupPanel() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const { mint, setMint } = useMint();
  const { loading, sig, error, run } = useTxRunner();
  const [topUpAmount, setTopUpAmount] = useState("10000");

  const handleCreate = () =>
    run(async () => {
      const result = await createTestMint(connection, wallet, 10_000);
      setMint(result.mint.toBase58());
      return result.sig;
    });

  const handleTopUp = () =>
    run(async () => {
      return mintMoreTestTokens(
        connection,
        wallet,
        new PublicKey(mint),
        Number(topUpAmount) || 0,
      );
    });

  return (
    <div className="card">
      <h3>Devnet test mint</h3>
      <p className="card-desc">
        Creates a fresh 6-decimal SPL mint (mint authority = your wallet), your
        ATA, and mints 10,000 test tokens. All later forms default to this mint
        so you can exercise the full flow without real USDC.
      </p>

      {mint ? (
        <div className="pill good" style={{ marginBottom: 10 }}>
          active mint <Addr value={mint} chars={6} />
        </div>
      ) : (
        <div className="pill warn" style={{ marginBottom: 10 }}>
          no test mint yet
        </div>
      )}

      <div className="row">
        <button
          className="btn"
          disabled={!wallet.connected || loading}
          onClick={handleCreate}
        >
          {loading ? "Working…" : "Create new test mint + mint 10,000"}
        </button>
      </div>

      {mint && (
        <div className="row" style={{ marginTop: 8 }}>
          <input
            value={topUpAmount}
            onChange={(e) => setTopUpAmount(e.target.value)}
            placeholder="amount"
          />
          <button
            className="btn secondary"
            disabled={!wallet.connected || loading}
            onClick={handleTopUp}
          >
            Top up
          </button>
        </div>
      )}

      <div className="field" style={{ marginTop: 10 }}>
        <label>Or use an existing mint</label>
        <input
          value={mint}
          onChange={(e) => setMint(e.target.value)}
          placeholder="mint pubkey"
        />
      </div>

      <TxResult sig={sig} error={error} />
    </div>
  );
}
