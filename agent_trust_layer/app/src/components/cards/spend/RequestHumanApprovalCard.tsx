import { useState } from "react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import BN from "bn.js";
import { useProgram } from "../../../hooks/useProgram";
import { useTxRunner } from "../../../hooks/useTxRunner";
import {
  treasuryPda,
  compartmentPda,
  policyPda,
  pendingPda,
} from "../../../lib/pda";
import { toBaseUnits } from "../../../lib/format";
import { TxResult } from "../../TxResult";
import { useT } from "../../../i18n";

function randomNonce(): string {
  return (
    BigInt(Date.now()) * 1000n +
    BigInt(Math.floor(Math.random() * 1000))
  ).toString();
}

export function RequestHumanApprovalCard() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();
  const [orgAuthority, setOrgAuthority] = useState("");
  const [destinationOwner, setDestinationOwner] = useState("");
  const [amount, setAmount] = useState("500");
  const [nonce, setNonce] = useState(randomNonce);

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const orgPk = new PublicKey(orgAuthority);
      const destOwnerPk = new PublicKey(destinationOwner);
      const [treasury] = treasuryPda(orgPk);
      const [compartment] = compartmentPda(treasury, publicKey);
      const [policy] = policyPda(compartment);
      const nonceBn = new BN(nonce);
      const [pending] = pendingPda(compartment, nonceBn);
      const amountBase = new BN(toBaseUnits(amount).toString());

      return program.methods
        .requestHumanApproval(amountBase, destOwnerPk, nonceBn)
        .accounts({
          payer: publicKey,
          agentAuthority: publicKey,
          compartment,
          policy,
          pending,
          systemProgram: SystemProgram.programId,
        } as never)
        .rpc();
    });

  return (
    <div className="card">
      <h3>{t("Request human approval")}</h3>
      <p className="card-desc">
        {t(
          "Stages an above-threshold spend for human co-signature. Your wallet acts as the agent authority + payer. Note the nonce — you'll need it to approve.",
        )}
      </p>
      <div className="field">
        <label>{t("Org authority pubkey (treasury owner)")}</label>
        <input
          value={orgAuthority}
          onChange={(e) => setOrgAuthority(e.target.value)}
        />
      </div>
      <div className="field">
        <label>{t("Destination owner wallet")}</label>
        <input
          value={destinationOwner}
          onChange={(e) => setDestinationOwner(e.target.value)}
        />
      </div>
      <div className="row">
        <div className="field">
          <label>{t("Amount (tokens)")}</label>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="field">
          <label>{t("Nonce")}</label>
          <input value={nonce} onChange={(e) => setNonce(e.target.value)} />
        </div>
      </div>
      <button
        className="btn"
        disabled={!program || loading || !orgAuthority || !destinationOwner}
        onClick={submit}
      >
        {loading ? t("Sending…") : t("Request approval")}
      </button>
      <TxResult sig={sig} error={error} />
    </div>
  );
}
