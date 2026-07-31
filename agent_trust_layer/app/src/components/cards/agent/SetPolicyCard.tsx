import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "../../../hooks/useProgram";
import { useTxRunner } from "../../../hooks/useTxRunner";
import { usePolicyForm } from "../../../hooks/usePolicyForm";
import { treasuryPda, compartmentPda, policyPda } from "../../../lib/pda";
import { TxResult } from "../../TxResult";
import { PolicyFields } from "../PolicyFields";

export function SetPolicyCard() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { loading, sig, error, run } = useTxRunner();
  const [agentAuthority, setAgentAuthority] = useState("");
  const form = usePolicyForm(publicKey?.toBase58() ?? "");

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error("Connect a wallet first.");
      const agentPk = new PublicKey(agentAuthority);
      const [treasury] = treasuryPda(publicKey);
      const [compartment] = compartmentPda(treasury, agentPk);
      const [policy] = policyPda(compartment);

      return program.methods
        .setPolicy(form.toArgs())
        .accounts({
          orgAuthority: publicKey,
          compartment,
          policy,
        } as never)
        .rpc();
    });

  return (
    <div className="card">
      <h3>Set policy</h3>
      <p className="card-desc">
        Updates an existing compartment's policy. Org authority only.
      </p>
      <div className="field">
        <label>Agent authority pubkey</label>
        <input
          value={agentAuthority}
          onChange={(e) => setAgentAuthority(e.target.value)}
        />
      </div>
      <PolicyFields form={form} />
      <button
        className="btn"
        disabled={!program || loading || !agentAuthority}
        onClick={submit}
      >
        {loading ? "Sending…" : "Update policy"}
      </button>
      <TxResult sig={sig} error={error} />
    </div>
  );
}
