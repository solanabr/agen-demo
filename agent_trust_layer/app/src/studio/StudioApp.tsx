import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useTreasury } from "../hooks/useOrgReads";
import { Onboarding } from "./Onboarding";
import { Home } from "./Home";
import { AddAgentFlow } from "./AddAgentFlow";
import { AgentDetail } from "./AgentDetail";
import { ApprovalsInbox } from "./ApprovalsInbox";
import { ActivityFeed } from "./ActivityFeed";
import { PublicKey } from "@solana/web3.js";
import { useT } from "../i18n";

type Screen =
  | { name: "home" }
  | { name: "addAgent" }
  | { name: "agent"; compartment: string }
  | { name: "approvals" }
  | { name: "activity" };

export function StudioApp() {
  const { t } = useT();
  const { publicKey, connected } = useWallet();
  const { treasury, loading, refresh } = useTreasury(publicKey ?? null);
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [onboarded, setOnboarded] = useState(false);

  if (!connected || !publicKey) {
    return (
      <div style={{ textAlign: "center", padding: "80px 20px" }}>
        <div style={{ fontSize: 42, marginBottom: 10 }}>👋</div>
        <h2 style={{ margin: "0 0 6px" }}>
          {t("Connect a wallet to get started")}
        </h2>
        <p className="muted" style={{ fontSize: 13.5 }}>
          {t(
            "Your wallet is your company account — connect one to set up Agen.",
          )}
        </p>
      </div>
    );
  }

  if (!loading && !treasury && !onboarded) {
    return (
      <Onboarding
        onDone={() => {
          setOnboarded(true);
          refresh();
        }}
      />
    );
  }

  const nav = (
    <div style={{ display: "flex", gap: 6, marginBottom: 18 }}>
      <NavButton
        label={t("Overview")}
        active={screen.name === "home" || screen.name === "agent"}
        onClick={() => setScreen({ name: "home" })}
      />
      <NavButton
        label={t("Approvals")}
        active={screen.name === "approvals"}
        onClick={() => setScreen({ name: "approvals" })}
      />
      <NavButton
        label={t("Activity")}
        active={screen.name === "activity"}
        onClick={() => setScreen({ name: "activity" })}
      />
    </div>
  );

  return (
    <div>
      {nav}
      {screen.name === "home" && (
        <Home
          orgAuthority={publicKey}
          onOpenAgent={(compartment) =>
            setScreen({ name: "agent", compartment })
          }
          onAddAgent={() => setScreen({ name: "addAgent" })}
          onOpenApprovals={() => setScreen({ name: "approvals" })}
          onOpenActivity={() => setScreen({ name: "activity" })}
        />
      )}
      {screen.name === "addAgent" && (
        <AddAgentFlow
          onCreated={(agentPubkey) => {
            void agentPubkey;
            setScreen({ name: "home" });
          }}
          onCancel={() => setScreen({ name: "home" })}
        />
      )}
      {screen.name === "agent" && (
        <AgentDetail
          compartmentPk={new PublicKey(screen.compartment)}
          onBack={() => setScreen({ name: "home" })}
        />
      )}
      {screen.name === "approvals" && (
        <ApprovalsInbox orgAuthority={publicKey} />
      )}
      {screen.name === "activity" && <ActivityFeed />}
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
