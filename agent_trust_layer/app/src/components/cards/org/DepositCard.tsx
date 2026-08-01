import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { useWallet } from "@solana/wallet-adapter-react";
import BN from "bn.js";
import { useProgram } from "../../../hooks/useProgram";
import { useTxRunner } from "../../../hooks/useTxRunner";
import { treasuryPda, ataFor } from "../../../lib/pda";
import { useMint } from "../../../context/MintContext";
import { toBaseUnits } from "../../../lib/format";
import { TxResult } from "../../TxResult";
import { useT } from "../../../i18n";

export function DepositCard() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { mint } = useMint();
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();
  const [amount, setAmount] = useState("500");

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const mintPk = new PublicKey(mint);
      const [treasury] = treasuryPda(publicKey);
      const treasuryAta = ataFor(mintPk, treasury, true);
      const depositorAta = ataFor(mintPk, publicKey, false);
      const amountBase = new BN(toBaseUnits(amount).toString());

      return program.methods
        .deposit(amountBase)
        .accounts({
          depositor: publicKey,
          depositorAta,
          treasury,
          treasuryAta,
          mint: mintPk,
          tokenProgram: TOKEN_PROGRAM_ID,
        } as never)
        .rpc();
    });

  return (
    <div className="card">
      <h3>{t("Deposit")}</h3>
      <p className="card-desc">
        {t(
          "Moves test tokens from your wallet's ATA into the org treasury ATA.",
        )}
      </p>
      <div className="field">
        <label>{t("Amount (tokens)")}</label>
        <input value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <button
        className="btn"
        disabled={!program || loading || !mint}
        onClick={submit}
      >
        {loading ? t("Sending…") : t("Deposit")}
      </button>
      <TxResult sig={sig} error={error} />
    </div>
  );
}
