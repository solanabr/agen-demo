import { useState } from "react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import BN from "bn.js";
import { useProgram } from "../hooks/useProgram";
import { useMint } from "../context/MintContext";
import { createTestMint } from "../lib/testMint";
import { treasuryPda, ataFor } from "../lib/pda";
import { toBaseUnits, decodeAnchorError } from "../lib/format";
import { useT } from "../i18n";

type Step = "intro" | "creating" | "funding" | "done";

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { t } = useT();
  const program = useProgram();
  const { connection } = useConnection();
  const wallet = useWallet();
  const { mint, setMint } = useMint();
  const [step, setStep] = useState<Step>("intro");
  const [depositAmount, setDepositAmount] = useState("5000");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const createCompanyAccount = async () => {
    setError(null);
    setBusy(true);
    try {
      if (!program || !wallet.publicKey)
        throw new Error(t("Connect a wallet first."));
      let mintPk = mint ? new PublicKey(mint) : null;
      if (!mintPk) {
        const result = await createTestMint(connection, wallet, 10_000);
        mintPk = result.mint;
        setMint(result.mint.toBase58());
      }
      const [treasury] = treasuryPda(wallet.publicKey);
      const treasuryAta = ataFor(mintPk, treasury, true);
      await program.methods
        .initializeTreasury()
        .accounts({
          orgAuthority: wallet.publicKey,
          treasury,
          mint: mintPk,
          treasuryAta,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        } as never)
        .rpc();
      setStep("funding");
    } catch (e) {
      setError(decodeAnchorError(e));
    } finally {
      setBusy(false);
    }
  };

  const addFunds = async () => {
    setError(null);
    setBusy(true);
    try {
      if (!program || !wallet.publicKey || !mint)
        throw new Error(t("Missing wallet or mint."));
      const mintPk = new PublicKey(mint);
      const [treasury] = treasuryPda(wallet.publicKey);
      const treasuryAta = ataFor(mintPk, treasury, true);
      const depositorAta = ataFor(mintPk, wallet.publicKey, false);
      const amountBase = new BN(toBaseUnits(depositAmount).toString());
      await program.methods
        .deposit(amountBase)
        .accounts({
          depositor: wallet.publicKey,
          depositorAta,
          treasury,
          treasuryAta,
          mint: mintPk,
          tokenProgram: TOKEN_PROGRAM_ID,
        } as never)
        .rpc();
      setStep("done");
    } catch (e) {
      setError(decodeAnchorError(e));
    } finally {
      setBusy(false);
    }
  };

  const steps: { key: Step; label: string }[] = [
    { key: "intro", label: t("Create account") },
    { key: "funding", label: t("Add funds") },
    { key: "done", label: t("Done") },
  ];
  const activeIndex = steps.findIndex(
    (s) => s.key === (step === "creating" ? "intro" : step),
  );

  return (
    <div style={{ maxWidth: 560, margin: "48px auto", textAlign: "center" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 8,
          marginBottom: 28,
        }}
      >
        {steps.map((s, i) => (
          <div
            key={s.key}
            style={{ display: "flex", alignItems: "center", gap: 8 }}
          >
            <div
              style={{
                width: 26,
                height: 26,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                fontWeight: 700,
                background:
                  i <= activeIndex ? "var(--accent)" : "var(--surface)",
                color: i <= activeIndex ? "#06140d" : "var(--muted)",
                border: `1px solid ${i <= activeIndex ? "var(--accent)" : "var(--hairline)"}`,
              }}
            >
              {i < activeIndex ? "✓" : i + 1}
            </div>
            {i < steps.length - 1 && (
              <div
                style={{
                  width: 40,
                  height: 1,
                  background:
                    i < activeIndex ? "var(--accent)" : "var(--hairline)",
                }}
              />
            )}
          </div>
        ))}
      </div>

      {step === "intro" || step === "creating" ? (
        <div
          className="card"
          style={{ padding: "32px 28px", borderRadius: 18 }}
        >
          <div style={{ fontSize: 40, marginBottom: 8 }}>🏢</div>
          <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>
            {t("Welcome to Agen")}
          </h2>
          <p
            className="muted"
            style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 22px" }}
          >
            {t(
              "Give AI agents a spending allowance you control — daily budgets, per-payment limits, and approvals for anything larger. Let's set up your company account.",
            )}
          </p>
          {error && (
            <div
              className="result-box err"
              style={{ textAlign: "left", marginBottom: 14 }}
            >
              {error}
            </div>
          )}
          <button
            className="btn"
            style={{ padding: "10px 20px" }}
            disabled={!wallet.connected || busy}
            onClick={createCompanyAccount}
          >
            {busy ? t("Setting up…") : t("Create your company account")}
          </button>
          {!wallet.connected && (
            <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
              {t("Connect a wallet first.")}
            </p>
          )}
        </div>
      ) : step === "funding" ? (
        <div
          className="card"
          style={{ padding: "32px 28px", borderRadius: 18 }}
        >
          <div style={{ fontSize: 40, marginBottom: 8 }}>💵</div>
          <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>{t("Add funds")}</h2>
          <p
            className="muted"
            style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 18px" }}
          >
            {t(
              "We've minted 10,000 test USDC to your wallet for devnet testing. Move some into your company account so agents can start spending from it.",
            )}
          </p>
          {error && (
            <div
              className="result-box err"
              style={{ textAlign: "left", marginBottom: 14 }}
            >
              {error}
            </div>
          )}
          <div
            style={{
              display: "flex",
              gap: 8,
              justifyContent: "center",
              marginBottom: 16,
            }}
          >
            <input
              style={{ maxWidth: 160, textAlign: "center" }}
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
            />
          </div>
          <button
            className="btn"
            style={{ padding: "10px 20px" }}
            disabled={busy}
            onClick={addFunds}
          >
            {busy ? t("Adding…") : t("Add funds")}
          </button>
        </div>
      ) : (
        <div
          className="card"
          style={{ padding: "32px 28px", borderRadius: 18 }}
        >
          <div style={{ fontSize: 40, marginBottom: 8 }}>🎉</div>
          <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>
            {t("You're all set")}
          </h2>
          <p
            className="muted"
            style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 20px" }}
          >
            {t(
              "Your company account is funded and ready. Add your first agent to give it a spending allowance.",
            )}
          </p>
          <button
            className="btn"
            style={{ padding: "10px 20px" }}
            onClick={onDone}
          >
            {t("Go to overview")}
          </button>
        </div>
      )}
    </div>
  );
}
