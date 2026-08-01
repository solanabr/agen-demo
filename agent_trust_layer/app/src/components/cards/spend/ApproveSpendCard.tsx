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
  pendingPda,
  ataFor,
} from "../../../lib/pda";
import { useMint } from "../../../context/MintContext";
import { formatTokenAmount, decodeAnchorError } from "../../../lib/format";
import { TxResult } from "../../TxResult";
import { useT } from "../../../i18n";

export function ApproveSpendCard() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { mint } = useMint();
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();
  const [orgAuthority, setOrgAuthority] = useState("");
  const [agentAuthority, setAgentAuthority] = useState("");
  const [nonce, setNonce] = useState("");
  const [destinationOwner, setDestinationOwner] = useState("");
  const [loadedAmount, setLoadedAmount] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadPending = async () => {
    setLoadError(null);
    setLoadedAmount(null);
    try {
      if (!program) throw new Error(t("Connect a wallet first."));
      const orgPk = new PublicKey(orgAuthority);
      const agentPk = new PublicKey(agentAuthority);
      const [treasury] = treasuryPda(orgPk);
      const [compartment] = compartmentPda(treasury, agentPk);
      const [pending] = pendingPda(compartment, new BN(nonce));
      const acct = await program.account.pendingSpend.fetch(pending);
      setDestinationOwner(acct.destinationOwner.toBase58());
      setLoadedAmount(formatTokenAmount(BigInt(acct.amount.toString())));
    } catch (e) {
      setLoadError(decodeAnchorError(e));
    }
  };

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const mintPk = new PublicKey(mint);
      const orgPk = new PublicKey(orgAuthority);
      const agentPk = new PublicKey(agentAuthority);
      const destOwnerPk = new PublicKey(destinationOwner);
      const [treasury] = treasuryPda(orgPk);
      const [compartment] = compartmentPda(treasury, agentPk);
      const [policy] = policyPda(compartment);
      const [reputation] = reputationPda(agentPk);
      const [pending] = pendingPda(compartment, new BN(nonce));
      const compartmentAta = ataFor(mintPk, compartment, true);
      const destinationAta = ataFor(mintPk, destOwnerPk, false);

      return program.methods
        .approveSpend()
        .accounts({
          rentDestination: publicKey,
          humanCosigner: publicKey,
          agentAuthority: publicKey,
          compartment,
          policy,
          reputation,
          pending,
          compartmentAta,
          destinationAta,
          mint: mintPk,
          tokenProgram: TOKEN_PROGRAM_ID,
        } as never)
        .rpc();
    });

  return (
    <div className="card">
      <h3>{t("Approve spend")}</h3>
      <p className="card-desc">
        {t(
          "Settles a pending above-threshold spend and closes it. This dashboard requires your connected wallet to be",
        )}{" "}
        <em>{t("all three")}</em>{" "}
        {t(
          "of rent_destination, human_cosigner and agent_authority — set human_cosigner to your own wallet when creating the policy to test this flow single-handedly.",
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
        <label>{t("Agent authority pubkey")}</label>
        <input
          value={agentAuthority}
          onChange={(e) => setAgentAuthority(e.target.value)}
        />
      </div>
      <div className="row">
        <div className="field">
          <label>{t("Nonce")}</label>
          <input value={nonce} onChange={(e) => setNonce(e.target.value)} />
        </div>
        <div
          style={{ display: "flex", alignItems: "flex-end", marginBottom: 10 }}
        >
          <button
            className="btn secondary small"
            disabled={!program || !orgAuthority || !agentAuthority || !nonce}
            onClick={loadPending}
            type="button"
          >
            {t("Load pending")}
          </button>
        </div>
      </div>
      {loadedAmount && (
        <div className="pill good" style={{ marginBottom: 8 }}>
          {t("amount:")} {loadedAmount}
        </div>
      )}
      {loadError && <div className="result-box err">{loadError}</div>}
      <div className="field">
        <label>{t("Destination owner wallet")}</label>
        <input
          value={destinationOwner}
          onChange={(e) => setDestinationOwner(e.target.value)}
        />
      </div>
      <button
        className="btn"
        disabled={
          !program ||
          loading ||
          !orgAuthority ||
          !agentAuthority ||
          !nonce ||
          !destinationOwner ||
          !mint
        }
        onClick={submit}
      >
        {loading ? t("Sending…") : t("Approve + settle")}
      </button>
      <TxResult sig={sig} error={error} />
    </div>
  );
}
