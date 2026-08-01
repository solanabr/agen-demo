import { useState } from "react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { useWallet } from "@solana/wallet-adapter-react";
import BN from "bn.js";
import { useProgram } from "../../../hooks/useProgram";
import { useTxRunner } from "../../../hooks/useTxRunner";
import { usePolicyForm } from "../../../hooks/usePolicyForm";
import {
  treasuryPda,
  compartmentPda,
  policyPda,
  reputationPda,
  ataFor,
} from "../../../lib/pda";
import { useMint } from "../../../context/MintContext";
import { toBaseUnits } from "../../../lib/format";
import { TxResult } from "../../TxResult";
import { PolicyFields } from "../PolicyFields";
import { useT } from "../../../i18n";

export function CreateCompartmentCard() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { mint } = useMint();
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();
  const [agentAuthority, setAgentAuthority] = useState("");
  const [initialFund, setInitialFund] = useState("0");
  const form = usePolicyForm(publicKey?.toBase58() ?? "");

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const mintPk = new PublicKey(mint);
      const agentPk = new PublicKey(agentAuthority);
      const [treasury] = treasuryPda(publicKey);
      const [reputation] = reputationPda(agentPk);
      const [compartment] = compartmentPda(treasury, agentPk);
      const [policy] = policyPda(compartment);
      const treasuryAta = ataFor(mintPk, treasury, true);
      const compartmentAta = ataFor(mintPk, compartment, true);
      const initialFundBase = new BN(toBaseUnits(initialFund).toString());

      return program.methods
        .createCompartment(form.toArgs(), initialFundBase)
        .accounts({
          orgAuthority: publicKey,
          treasury,
          agentAuthority: agentPk,
          reputation,
          compartment,
          policy,
          mint: mintPk,
          treasuryAta,
          compartmentAta,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        } as never)
        .rpc();
    });

  return (
    <div className="card">
      <h3>{t("Create compartment")}</h3>
      <p className="card-desc">
        {t(
          "Isolated per-agent sub-vault + policy under your treasury. The agent must already be registered (reputation PDA must exist).",
        )}
      </p>
      <div className="field">
        <label>{t("Agent authority pubkey")}</label>
        <input
          value={agentAuthority}
          onChange={(e) => setAgentAuthority(e.target.value)}
        />
      </div>
      <PolicyFields form={form} />
      <div className="field">
        <label>{t("Initial fund (tokens, from treasury)")}</label>
        <input
          value={initialFund}
          onChange={(e) => setInitialFund(e.target.value)}
        />
      </div>
      <button
        className="btn"
        disabled={!program || loading || !agentAuthority || !mint}
        onClick={submit}
      >
        {loading ? t("Sending…") : t("Create compartment")}
      </button>
      <TxResult sig={sig} error={error} />
    </div>
  );
}
