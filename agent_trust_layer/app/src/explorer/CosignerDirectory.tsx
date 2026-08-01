import { useState } from "react";
import BN from "bn.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "../hooks/useProgram";
import { useTxRunner } from "../hooks/useTxRunner";
import { registerCosigner } from "../lib/campaigns";
import type { EcosystemData } from "../hooks/useExplorerReads";
import { Avatar, friendlyNameOf } from "../studio/ui/Avatar";
import { CopyAddress } from "../studio/ui/CopyAddress";
import { Money } from "../studio/ui/Money";
import { TxResult } from "../components/TxResult";
import { CampaignsPending } from "./CampaignsPending";
import { toBaseUnits } from "../lib/format";
import { useT } from "../i18n";

export function CosignerDirectory({
  data,
  onRegistered,
}: {
  data: EcosystemData;
  onRegistered: () => void;
}) {
  const { t } = useT();
  if (!data.campaignsAvailable)
    return <CampaignsPending what="The co-signer marketplace" />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card" style={{ borderRadius: 16, padding: 20 }}>
        <h2 style={{ fontSize: 15, margin: "0 0 4px", fontWeight: 650 }}>
          {t("Co-signer marketplace")}
        </h2>
        <p className="muted" style={{ fontSize: 12.5, margin: "0 0 16px" }}>
          {t(
            "Registered co-signers who approve high-value agent spends for a fee.",
          )}
        </p>

        {data.cosigners.length === 0 ? (
          <div style={{ textAlign: "center", padding: "24px 0" }}>
            <div style={{ fontSize: 26, marginBottom: 6 }}>🤝</div>
            <div className="muted" style={{ fontSize: 13 }}>
              {t("No co-signers registered yet.")}
            </div>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>{t("Co-signer")}</th>
                  <th>{t("Fee / approval")}</th>
                  <th>{t("Approvals")}</th>
                  <th>{t("Volume cosigned")}</th>
                  <th>{t("Status")}</th>
                </tr>
              </thead>
              <tbody>
                {data.cosigners.map((c) => {
                  const key = c.account.authority.toBase58();
                  return (
                    <tr key={c.pubkey.toBase58()}>
                      <td>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <Avatar pubkey={key} size={22} />
                          {friendlyNameOf(key)}
                          <CopyAddress value={key} />
                        </span>
                      </td>
                      <td className="tnum">
                        <Money amount={c.account.feePerApproval} />
                      </td>
                      <td className="tnum">
                        {c.account.approvalsCount.toString()}
                      </td>
                      <td className="tnum">
                        <Money amount={c.account.totalVolumeCosigned} />
                      </td>
                      <td>
                        <span
                          className={`pill ${c.account.active ? "good" : ""}`}
                        >
                          {c.account.active ? t("Active") : t("Inactive")}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <RegisterCosigner onRegistered={onRegistered} />
    </div>
  );
}

function RegisterCosigner({ onRegistered }: { onRegistered: () => void }) {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();
  const [fee, setFee] = useState("1");

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      const feePerApproval = new BN(toBaseUnits(fee).toString());
      const sigStr = await registerCosigner(program, {
        authority: publicKey,
        feePerApproval,
      });
      onRegistered();
      return sigStr;
    });

  return (
    <div className="card" style={{ borderRadius: 16, padding: 20 }}>
      <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 650 }}>
        {t("Register as a co-signer")}
      </h3>
      <p className="muted" style={{ fontSize: 12.5, margin: "0 0 14px" }}>
        {t("List your wallet as a paid approver for high-value agent spends.")}
      </p>

      {!publicKey ? (
        <div className="result-box" style={{ marginTop: 0 }}>
          {t("Connect a wallet to register.")}
        </div>
      ) : (
        <>
          <div className="field">
            <label>{t("Fee per approval (USDC)")}</label>
            <input value={fee} onChange={(e) => setFee(e.target.value)} />
          </div>
          <button
            className="btn"
            disabled={!program || loading || !fee}
            onClick={submit}
          >
            {loading ? t("Registering…") : t("Register")}
          </button>
        </>
      )}

      <TxResult sig={sig} error={error} />
    </div>
  );
}
