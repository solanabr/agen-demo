import {
  campaignName,
  CAMPAIGN_STATUS,
  type CampaignAccount,
  type Decoded,
} from "../lib/campaigns";
import { Money } from "../studio/ui/Money";
import { Avatar, friendlyNameOf } from "../studio/ui/Avatar";
import { ProgressBar } from "../studio/ui/ProgressBar";
import { formatTokenAmount } from "../lib/format";
import { useT } from "../i18n";

function statusTone(status: number): "good" | "warn" | "" {
  if (status === 0) return "good";
  if (status === 1) return "warn";
  return "";
}

export function CampaignCard({
  campaign,
  enrolled,
  onOpen,
}: {
  campaign: Decoded<CampaignAccount>;
  enrolled: number;
  onOpen: () => void;
}) {
  const { t } = useT();
  const a = campaign.account;
  const funded = BigInt(a.totalFunded.toString());
  const rebated = BigInt(a.totalRebated.toString());
  const remaining = funded > rebated ? funded - rebated : 0n;
  const remainingFraction =
    funded > 0n ? Number(remaining) / Number(funded) : 0;
  const sponsor = a.sponsorAuthority.toBase58();
  const tone = remainingFraction < 0.15 ? "crit" : "good";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="card"
      style={{
        borderRadius: 16,
        padding: 18,
        textAlign: "left",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        gap: 12,
        fontFamily: "var(--sans)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 10,
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 650 }}>
            {campaignName(a.name)}
          </div>
          <div
            className="muted"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              marginTop: 4,
            }}
          >
            <Avatar pubkey={sponsor} size={18} />
            <span style={{ fontSize: 11.5 }}>{friendlyNameOf(sponsor)}</span>
          </div>
        </div>
        <span className={`pill ${statusTone(a.status)}`}>
          {CAMPAIGN_STATUS[a.status] ? t(CAMPAIGN_STATUS[a.status]) : "—"}
        </span>
      </div>

      <div style={{ display: "flex", gap: 20 }}>
        <div>
          <div className="tnum" style={{ fontSize: 20, fontWeight: 650 }}>
            {(a.rebateBps / 100).toFixed(2)}%
          </div>
          <div className="muted" style={{ fontSize: 10.5 }}>
            {t("rebate")}
          </div>
        </div>
        <div>
          <div className="tnum" style={{ fontSize: 20, fontWeight: 650 }}>
            {enrolled}
          </div>
          <div className="muted" style={{ fontSize: 10.5 }}>
            {t("enrolled")}
          </div>
        </div>
        <div>
          <div className="tnum" style={{ fontSize: 20, fontWeight: 650 }}>
            {a.sponsoredDestinations.length}
          </div>
          <div className="muted" style={{ fontSize: 10.5 }}>
            {t("destinations")}
          </div>
        </div>
      </div>

      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 11,
            marginBottom: 5,
          }}
        >
          <span className="muted">{t("Pool remaining")}</span>
          <span className="tnum">
            {formatTokenAmount(remaining)} / {formatTokenAmount(funded)}
          </span>
        </div>
        <ProgressBar fraction={remainingFraction} tone={tone} />
      </div>

      <div className="muted" style={{ fontSize: 11 }}>
        {t("max rebate / agent")} <Money amount={a.maxRebatePerCompartment} />
      </div>
    </button>
  );
}
