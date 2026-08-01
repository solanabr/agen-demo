import { useState } from "react";
import { useEcosystem } from "../hooks/useExplorerReads";
import { useT } from "../i18n";
import { EcosystemStats } from "./EcosystemStats";
import { CampaignList } from "./CampaignList";
import { CampaignDetail } from "./CampaignDetail";
import { Leaderboard } from "./Leaderboard";
import { CosignerDirectory } from "./CosignerDirectory";

type Screen =
  | { name: "overview" }
  | { name: "campaigns" }
  | { name: "campaignDetail"; campaign: string }
  | { name: "leaderboard" }
  | { name: "cosigners" };

export function ExplorerApp() {
  const { data, loading, refresh, fromSnapshot, generatedAt } = useEcosystem();
  const { t } = useT();
  const [screen, setScreen] = useState<Screen>({ name: "overview" });

  const selected =
    screen.name === "campaignDetail"
      ? data.campaigns.find((c) => c.pubkey.toBase58() === screen.campaign)
      : undefined;

  const tabActive =
    screen.name === "campaignDetail" ? "campaigns" : screen.name;

  const nav = (
    <div
      style={{ display: "flex", gap: 6, marginBottom: 18, flexWrap: "wrap" }}
    >
      <NavButton
        label={t("Overview")}
        active={tabActive === "overview"}
        onClick={() => setScreen({ name: "overview" })}
      />
      <NavButton
        label={t("Campaigns")}
        active={tabActive === "campaigns"}
        onClick={() => setScreen({ name: "campaigns" })}
      />
      <NavButton
        label={t("Leaderboard")}
        active={tabActive === "leaderboard"}
        onClick={() => setScreen({ name: "leaderboard" })}
      />
      <NavButton
        label={t("Co-signers")}
        active={tabActive === "cosigners"}
        onClick={() => setScreen({ name: "cosigners" })}
      />
    </div>
  );

  return (
    <div>
      {nav}
      {screen.name === "overview" && (
        <EcosystemStats
          data={data}
          loading={loading}
          fromSnapshot={fromSnapshot}
          generatedAt={generatedAt}
        />
      )}
      {screen.name === "campaigns" && (
        <CampaignList
          data={data}
          onOpen={(campaign) => setScreen({ name: "campaignDetail", campaign })}
        />
      )}
      {screen.name === "campaignDetail" &&
        (selected ? (
          <CampaignDetail
            campaign={selected}
            data={data}
            onBack={() => setScreen({ name: "campaigns" })}
            onClipped={refresh}
          />
        ) : (
          <CampaignList
            data={data}
            onOpen={(campaign) =>
              setScreen({ name: "campaignDetail", campaign })
            }
          />
        ))}
      {screen.name === "leaderboard" && <Leaderboard data={data} />}
      {screen.name === "cosigners" && (
        <CosignerDirectory data={data} onRegistered={refresh} />
      )}
    </div>
  );
}

function NavButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={active ? "btn small" : "btn secondary small"}
      style={{ borderRadius: 100, padding: "6px 14px" }}
    >
      {label}
    </button>
  );
}
