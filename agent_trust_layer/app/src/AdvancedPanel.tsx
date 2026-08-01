import { DevnetSetupPanel } from "./components/DevnetSetupPanel";
import { InitializeTreasuryCard } from "./components/cards/org/InitializeTreasuryCard";
import { DepositCard } from "./components/cards/org/DepositCard";
import { RegisterAgentCard } from "./components/cards/agent/RegisterAgentCard";
import { CreateCompartmentCard } from "./components/cards/agent/CreateCompartmentCard";
import { SetPolicyCard } from "./components/cards/agent/SetPolicyCard";
import { AgentSpendCard } from "./components/cards/spend/AgentSpendCard";
import { RequestHumanApprovalCard } from "./components/cards/spend/RequestHumanApprovalCard";
import { ApproveSpendCard } from "./components/cards/spend/ApproveSpendCard";
import { CloseCompartmentCard } from "./components/cards/admin/CloseCompartmentCard";
import { LiveReadsPanel } from "./components/LiveReadsPanel";
import { AuditFeed } from "./components/AuditFeed";
import { useT } from "./i18n";

/** The original raw-instruction operator panel — kept fully intact as "Advanced" mode. */
export function AdvancedPanel() {
  const { t } = useT();
  return (
    <div>
      <div className="section-label">{t("Devnet test setup")}</div>
      <div className="grid">
        <DevnetSetupPanel />
      </div>

      <div className="section-label">{t("Org setup — treasury & funding")}</div>
      <div className="grid">
        <InitializeTreasuryCard />
        <DepositCard />
      </div>

      <div className="section-label">
        {t("Agent — identity, compartments & policy")}
      </div>
      <div className="grid">
        <RegisterAgentCard />
        <CreateCompartmentCard />
        <SetPolicyCard />
      </div>

      <div className="section-label">
        {t("Spend — agent execution & human approval")}
      </div>
      <div className="grid">
        <AgentSpendCard />
        <RequestHumanApprovalCard />
        <ApproveSpendCard />
      </div>

      <div className="section-label">{t("Admin")}</div>
      <div className="grid">
        <CloseCompartmentCard />
      </div>

      <div className="section-label">{t("Live reads")}</div>
      <LiveReadsPanel />

      <div className="section-label">{t("Audit trail")}</div>
      <AuditFeed />
    </div>
  );
}
