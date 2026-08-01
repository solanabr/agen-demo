import { PublicKey, SystemProgram } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "../../../hooks/useProgram";
import { useTxRunner } from "../../../hooks/useTxRunner";
import { treasuryPda, ataFor } from "../../../lib/pda";
import { useMint } from "../../../context/MintContext";
import { TxResult } from "../../TxResult";
import { useT } from "../../../i18n";

export function InitializeTreasuryCard() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { mint } = useMint();
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const mintPk = new PublicKey(mint);
      const [treasury] = treasuryPda(publicKey);
      const treasuryAta = ataFor(mintPk, treasury, true);

      return program.methods
        .initializeTreasury()
        .accounts({
          orgAuthority: publicKey,
          treasury,
          mint: mintPk,
          treasuryAta,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        } as never)
        .rpc();
    });

  return (
    <div className="card">
      <h3>{t("Initialize treasury")}</h3>
      <p className="card-desc">
        {t(
          "Creates your org treasury PDA + its USDC ATA. One per connected wallet (org authority). Uses the active test mint above.",
        )}
      </p>
      <button
        className="btn"
        disabled={!program || loading || !mint}
        onClick={submit}
      >
        {loading ? t("Sending…") : t("Initialize treasury")}
      </button>
      <TxResult sig={sig} error={error} />
    </div>
  );
}
