import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { useWallet } from "@solana/wallet-adapter-react";
import BN from "bn.js";
import { useProgram } from "../../../hooks/useProgram";
import { useTxRunner } from "../../../hooks/useTxRunner";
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
import { useT } from "../../../i18n";

export function AgentSpendCard() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { mint } = useMint();
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();
  const [orgAuthority, setOrgAuthority] = useState("");
  const [destinationOwner, setDestinationOwner] = useState("");
  const [amount, setAmount] = useState("10");

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const mintPk = new PublicKey(mint);
      const orgPk = new PublicKey(orgAuthority);
      const destOwnerPk = new PublicKey(destinationOwner);
      const [treasury] = treasuryPda(orgPk);
      const [compartment] = compartmentPda(treasury, publicKey);
      const [policy] = policyPda(compartment);
      const [reputation] = reputationPda(publicKey);
      const compartmentAta = ataFor(mintPk, compartment, true);
      const destinationAta = ataFor(mintPk, destOwnerPk, false);
      const amountBase = new BN(toBaseUnits(amount).toString());

      return program.methods
        .agentSpend(amountBase)
        .accounts({
          agentAuthority: publicKey,
          compartment,
          policy,
          reputation,
          compartmentAta,
          destinationAta,
          mint: mintPk,
          tokenProgram: TOKEN_PROGRAM_ID,
        } as never)
        .rpc();
    });

  return (
    <div className="card">
      <h3>{t("Agent spend")}</h3>
      <p className="card-desc">
        {t(
          'Your connected wallet acts as the agent authority (signer). Routine policy blocks (over max/tx, over rolling cap, not allowlisted) do NOT revert — they succeed as a recorded, blocked AuditEvent (see live feed below). Amounts above the approval threshold will error — use "Request human approval" instead.',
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
      <div className="field">
        <label>{t("Amount (tokens)")}</label>
        <input value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <button
        className="btn"
        disabled={
          !program || loading || !orgAuthority || !destinationOwner || !mint
        }
        onClick={submit}
      >
        {loading ? t("Sending…") : t("Spend")}
      </button>
      <TxResult sig={sig} error={error} />
    </div>
  );
}
