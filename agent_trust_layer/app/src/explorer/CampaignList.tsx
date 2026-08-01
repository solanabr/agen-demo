import { enrolledCount, type EcosystemData } from "../hooks/useExplorerReads";
import { useT } from "../i18n";
import { CampaignCard } from "./CampaignCard";
import { CampaignsPending } from "./CampaignsPending";

export function CampaignList({
  data,
  onOpen,
}: {
  data: EcosystemData;
  onOpen: (campaignPk: string) => void;
}) {
  const { t } = useT();
  if (!data.campaignsAvailable) return <CampaignsPending />;

  if (data.campaigns.length === 0) {
    return (
      <div
        className="card"
        style={{ borderRadius: 16, padding: 28, textAlign: "center" }}
      >
        <div style={{ fontSize: 32, marginBottom: 8 }}>🎟️</div>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>
          {t("No campaigns yet")}
        </div>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          {t("Brands haven't funded any rebate pools yet — check back soon.")}
        </p>
      </div>
    );
  }

  return (
    <div className="grid">
      {data.campaigns.map((c) => (
        <CampaignCard
          key={c.pubkey.toBase58()}
          campaign={c}
          enrolled={enrolledCount(data.clips, c.pubkey)}
          onOpen={() => onOpen(c.pubkey.toBase58())}
        />
      ))}
    </div>
  );
}
