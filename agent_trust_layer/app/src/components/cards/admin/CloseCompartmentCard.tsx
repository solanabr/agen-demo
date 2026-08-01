import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "../../../hooks/useProgram";
import { useTxRunner } from "../../../hooks/useTxRunner";
import {
  treasuryPda,
  compartmentPda,
  policyPda,
  ataFor,
} from "../../../lib/pda";
import { useMint } from "../../../context/MintContext";
import { TxResult } from "../../TxResult";
import { useT } from "../../../i18n";

export function CloseCompartmentCard() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { mint } = useMint();
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();
  const [agentAuthority, setAgentAuthority] = useState("");

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const mintPk = new PublicKey(mint);
      const agentPk = new PublicKey(agentAuthority);
      const [treasury] = treasuryPda(publicKey);
      const [compartment] = compartmentPda(treasury, agentPk);
      const [policy] = policyPda(compartment);
      const compartmentAta = ataFor(mintPk, compartment, true);
      const treasuryAta = ataFor(mintPk, treasury, true);

      return program.methods
        .closeCompartment()
        .accounts({
          orgAuthority: publicKey,
          treasury,
          agentAuthority: agentPk,
          compartment,
          policy,
          compartmentAta,
          treasuryAta,
          mint: mintPk,
          tokenProgram: TOKEN_PROGRAM_ID,
        } as never)
        .rpc();
    });

  return (
    <div className="card">
      <h3>{t("Close compartment")}</h3>
      <p className="card-desc">
        {t(
          "Sweeps residual compartment balance back to treasury and closes the compartment + policy (reputation record is preserved). Org authority only.",
        )}
      </p>
      <div className="field">
        <label>{t("Agent authority pubkey")}</label>
        <input
          value={agentAuthority}
          onChange={(e) => setAgentAuthority(e.target.value)}
        />
      </div>
      <button
        className="btn"
        disabled={!program || loading || !agentAuthority || !mint}
        onClick={submit}
      >
        {loading ? t("Sending…") : t("Close compartment")}
      </button>
      <TxResult sig={sig} error={error} />
    </div>
  );
}
