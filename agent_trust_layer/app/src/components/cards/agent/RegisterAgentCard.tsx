import { useState } from "react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "../../../hooks/useProgram";
import { useTxRunner } from "../../../hooks/useTxRunner";
import { reputationPda } from "../../../lib/pda";
import { TxResult } from "../../TxResult";
import { useT } from "../../../i18n";

export function RegisterAgentCard() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();
  const [agentAuthority, setAgentAuthority] = useState("");

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const agentPk = new PublicKey(agentAuthority);
      const [reputation] = reputationPda(agentPk);

      return program.methods
        .registerAgent()
        .accounts({
          payer: publicKey,
          agentAuthority: agentPk,
          reputation,
          systemProgram: SystemProgram.programId,
        } as never)
        .rpc();
    });

  return (
    <div className="card">
      <h3>{t("Register agent")}</h3>
      <p className="card-desc">
        {t(
          "Creates the agent's global, portable reputation record (not org-scoped). Required before creating a compartment for this agent.",
        )}
      </p>
      <div className="field">
        <label>{t("Agent authority pubkey")}</label>
        <input
          value={agentAuthority}
          onChange={(e) => setAgentAuthority(e.target.value)}
          placeholder={t("e.g. your own wallet pubkey for local testing")}
        />
      </div>
      <button
        className="btn"
        disabled={!program || loading || !agentAuthority}
        onClick={submit}
      >
        {loading ? t("Sending…") : t("Register agent")}
      </button>
      <TxResult sig={sig} error={error} />
    </div>
  );
}
