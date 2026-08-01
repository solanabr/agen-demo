import { useState } from "react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { useWallet } from "@solana/wallet-adapter-react";
import BN from "bn.js";
import { useProgram } from "../hooks/useProgram";
import { useMint } from "../context/MintContext";
import { createStudioAgent } from "../lib/agentKeys";
import {
  treasuryPda,
  compartmentPda,
  policyPda,
  reputationPda,
  ataFor,
} from "../lib/pda";
import { toBaseUnits, decodeAnchorError } from "../lib/format";
import { useT } from "../i18n";

export function AddAgentFlow({
  onCreated,
  onCancel,
}: {
  onCreated: (agentPubkey: string) => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  const program = useProgram();
  const { publicKey } = useWallet();
  const { mint } = useMint();

  const [name, setName] = useState("");
  const [dailyBudget, setDailyBudget] = useState("500");
  const [maxPerPayment, setMaxPerPayment] = useState("100");
  const [approveOver, setApproveOver] = useState("250");
  const [startingAllowance, setStartingAllowance] = useState("0");
  const [recipients, setRecipients] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!program || !publicKey || !mint) {
      setError(
        t("Connect a wallet and make sure your company account is funded."),
      );
      return;
    }
    if (!name.trim()) {
      setError(t("Give your agent a name."));
      return;
    }
    setBusy(true);
    try {
      const mintPk = new PublicKey(mint);
      const agent = createStudioAgent(name.trim());
      const agentPk = new PublicKey(agent.pubkey);
      const [treasury] = treasuryPda(publicKey);
      const [reputation] = reputationPda(agentPk);
      const [compartment] = compartmentPda(treasury, agentPk);
      const [policy] = policyPda(compartment);
      const treasuryAta = ataFor(mintPk, treasury, true);
      const compartmentAta = ataFor(mintPk, compartment, true);

      const allowlist = recipients
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => new PublicKey(s));

      await program.methods
        .registerAgent()
        .accounts({
          payer: publicKey,
          agentAuthority: agentPk,
          reputation,
          systemProgram: SystemProgram.programId,
        } as never)
        .rpc();

      await program.methods
        .createCompartment(
          {
            spendCapPerPeriod: new BN(toBaseUnits(dailyBudget).toString()),
            periodDuration: new BN(86_400),
            maxAmountPerTx: new BN(toBaseUnits(maxPerPayment).toString()),
            approvalThreshold: new BN(toBaseUnits(approveOver).toString()),
            humanCosigner: publicKey,
            allowlist,
            allowlistEnabled: allowlist.length > 0,
          },
          new BN(toBaseUnits(startingAllowance).toString()),
        )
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

      onCreated(agent.pubkey);
    } catch (e) {
      setError(decodeAnchorError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="card"
      style={{ maxWidth: 480, margin: "0 auto", borderRadius: 16, padding: 24 }}
    >
      <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>{t("Add an agent")}</h2>
      <p className="muted" style={{ fontSize: 13, margin: "0 0 20px" }}>
        {t("Give it a name and set the spending rules it has to follow.")}
      </p>

      <div className="field">
        <label>{t("Agent name")}</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("e.g. Support Bot")}
          style={{ fontFamily: "var(--sans)" }}
        />
      </div>

      <div className="row">
        <div className="field">
          <label>{t("Daily budget (USDC)")}</label>
          <input
            value={dailyBudget}
            onChange={(e) => setDailyBudget(e.target.value)}
          />
        </div>
        <div className="field">
          <label>{t("Max per payment (USDC)")}</label>
          <input
            value={maxPerPayment}
            onChange={(e) => setMaxPerPayment(e.target.value)}
          />
        </div>
      </div>

      <div className="field">
        <label>{t("Require my approval above (USDC)")}</label>
        <input
          value={approveOver}
          onChange={(e) => setApproveOver(e.target.value)}
        />
      </div>

      <div className="field">
        <label>{t("Starting allowance (USDC, optional)")}</label>
        <input
          value={startingAllowance}
          onChange={(e) => setStartingAllowance(e.target.value)}
        />
      </div>

      <div className="field">
        <label>
          {t("Allowed recipients (optional — leave blank to allow any)")}
        </label>
        <input
          value={recipients}
          onChange={(e) => setRecipients(e.target.value)}
          placeholder={t("comma-separated wallet addresses")}
        />
      </div>

      {error && <div className="result-box err">{error}</div>}

      <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
        <button className="btn secondary" onClick={onCancel} disabled={busy}>
          {t("Cancel")}
        </button>
        <button
          className="btn"
          onClick={submit}
          disabled={busy}
          style={{ flex: 1 }}
        >
          {busy ? t("Creating…") : t("Add agent")}
        </button>
      </div>
    </div>
  );
}
