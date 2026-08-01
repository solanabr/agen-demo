import { useMemo, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "../hooks/useProgram";
import { useTxRunner } from "../hooks/useTxRunner";
import { useTreasury, useCompartments } from "../hooks/useOrgReads";
import { clipPda, clipCoupon } from "../lib/campaigns";
import {
  campaignName,
  CAMPAIGN_STATUS,
  type CampaignAccount,
  type Decoded,
} from "../lib/campaigns";
import { policyPda } from "../lib/pda";
import { Avatar, friendlyNameOf } from "../studio/ui/Avatar";
import { CopyAddress } from "../studio/ui/CopyAddress";
import { ProgressBar } from "../studio/ui/ProgressBar";
import { TxResult } from "../components/TxResult";
import { enrolledCount, type EcosystemData } from "../hooks/useExplorerReads";
import { formatTokenAmount } from "../lib/format";
import { useT } from "../i18n";

export function CampaignDetail({
  campaign,
  data,
  onBack,
  onClipped,
}: {
  campaign: Decoded<CampaignAccount>;
  data: EcosystemData;
  onBack: () => void;
  onClipped: () => void;
}) {
  const { t } = useT();
  const a = campaign.account;
  const funded = BigInt(a.totalFunded.toString());
  const rebated = BigInt(a.totalRebated.toString());
  const remaining = funded > rebated ? funded - rebated : 0n;
  const remainingFraction =
    funded > 0n ? Number(remaining) / Number(funded) : 0;
  const sponsor = a.sponsorAuthority.toBase58();

  return (
    <div>
      <button
        type="button"
        className="btn secondary small"
        onClick={onBack}
        style={{ borderRadius: 100, marginBottom: 14 }}
      >
        {t("← Back to campaigns")}
      </button>

      <div className="card" style={{ borderRadius: 18, padding: 24 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h2 style={{ margin: "0 0 6px", fontSize: 22 }}>
              {campaignName(a.name)}
            </h2>
            <div
              className="muted"
              style={{ display: "flex", alignItems: "center", gap: 6 }}
            >
              <Avatar pubkey={sponsor} size={20} />
              <span style={{ fontSize: 12.5 }}>
                {t("sponsored by {name}", { name: friendlyNameOf(sponsor) })}
              </span>
              <CopyAddress value={sponsor} />
            </div>
          </div>
          <span
            className={`pill ${a.status === 0 ? "good" : a.status === 1 ? "warn" : ""}`}
          >
            {CAMPAIGN_STATUS[a.status] ? t(CAMPAIGN_STATUS[a.status]) : "—"}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            gap: 28,
            margin: "20px 0",
            flexWrap: "wrap",
          }}
        >
          <Metric
            label={t("Rebate")}
            value={`${(a.rebateBps / 100).toFixed(2)}%`}
          />
          <Metric
            label={t("Enrolled agents")}
            value={enrolledCount(data.clips, campaign.pubkey)}
          />
          <Metric
            label={t("Max rebate / agent")}
            value={formatTokenAmount(a.maxRebatePerCompartment)}
          />
          <Metric
            label={t("Total rebated")}
            value={formatTokenAmount(a.totalRebated)}
          />
        </div>

        <div style={{ marginBottom: 8 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 11.5,
              marginBottom: 5,
            }}
          >
            <span className="muted">{t("Pool remaining")}</span>
            <span className="tnum">
              {formatTokenAmount(remaining)} / {formatTokenAmount(funded)} USDC
            </span>
          </div>
          <ProgressBar
            fraction={remainingFraction}
            tone={remainingFraction < 0.15 ? "crit" : "good"}
          />
        </div>

        <div className="section-label">{t("Sponsored destinations")}</div>
        {a.sponsoredDestinations.length === 0 ? (
          <div className="muted" style={{ fontSize: 12.5 }}>
            {t("No destinations configured.")}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {a.sponsoredDestinations.map((d) => {
              const key = d.toBase58();
              return (
                <div
                  key={key}
                  style={{ display: "flex", alignItems: "center", gap: 8 }}
                >
                  <Avatar pubkey={key} size={22} />
                  <span style={{ fontSize: 12.5 }}>{friendlyNameOf(key)}</span>
                  <CopyAddress value={key} />
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ClipCoupon campaign={campaign} data={data} onClipped={onClipped} />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <div className="tnum" style={{ fontSize: 22, fontWeight: 650 }}>
        {value}
      </div>
      <div className="muted" style={{ fontSize: 11 }}>
        {label}
      </div>
    </div>
  );
}

function ClipCoupon({
  campaign,
  data,
  onClipped,
}: {
  campaign: Decoded<CampaignAccount>;
  data: EcosystemData;
  onClipped: () => void;
}) {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { treasuryPk } = useTreasury(publicKey ?? null);
  const { compartments } = useCompartments(treasuryPk);
  const { loading, sig, error, run } = useTxRunner();
  const { t } = useT();
  const [selected, setSelected] = useState("");

  const clippedSet = useMemo(() => {
    const target = campaign.pubkey.toBase58();
    return new Set(
      data.clips
        .filter((c) => c.account.campaign.toBase58() === target)
        .map((c) => c.account.compartment.toBase58()),
    );
  }, [data.clips, campaign.pubkey]);

  const submit = () =>
    run(async () => {
      if (!program || !publicKey) throw new Error(t("Connect a wallet first."));
      if (!selected) throw new Error(t("Pick an agent to enroll."));
      const compartment = new PublicKey(selected);
      const [policy] = policyPda(compartment);
      const sigStr = await clipCoupon(program, {
        orgAuthority: publicKey,
        compartment,
        policy,
        campaign: campaign.pubkey,
      });
      onClipped();
      return sigStr;
    });

  if (!data.campaignsAvailable) return null;

  return (
    <div
      className="card"
      style={{ borderRadius: 16, padding: 20, marginTop: 16 }}
    >
      <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 650 }}>
        {t("Clip this coupon")}
      </h3>
      <p className="muted" style={{ fontSize: 12.5, margin: "0 0 14px" }}>
        {t(
          "Enroll one of your agent compartments — qualifying spends to the sponsored destinations earn the {pct}% rebate.",
          { pct: (campaign.account.rebateBps / 100).toFixed(2) },
        )}
      </p>

      {!publicKey ? (
        <div className="result-box" style={{ marginTop: 0 }}>
          {t("Connect your organization's wallet to enroll an agent.")}
        </div>
      ) : compartments.length === 0 ? (
        <div className="muted" style={{ fontSize: 12.5 }}>
          {t("No agent compartments found for this wallet.")}
        </div>
      ) : (
        <>
          <div className="field">
            <label>{t("Agent compartment")}</label>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">{t("Select an agent…")}</option>
              {compartments.map(({ pubkey, account }) => {
                const key = pubkey.toBase58();
                const already = clippedSet.has(key);
                return (
                  <option key={key} value={key} disabled={already}>
                    {friendlyNameOf(account.agentAuthority.toBase58())}
                    {already ? t(" (enrolled)") : ""}
                  </option>
                );
              })}
            </select>
          </div>
          <button
            className="btn"
            disabled={!program || loading || !selected}
            onClick={submit}
          >
            {loading ? t("Clipping…") : t("Clip coupon")}
          </button>
        </>
      )}

      {selected && clippedSet.has(selected) && (
        <div className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>
          {(() => {
            const [clip] = clipPda(campaign.pubkey, new PublicKey(selected));
            return t("Clip account {name}", {
              name: friendlyNameOf(clip.toBase58()),
            });
          })()}
        </div>
      )}

      <TxResult sig={sig} error={error} />
    </div>
  );
}
