import type { usePolicyForm } from "../../hooks/usePolicyForm";
import { useT } from "../../i18n";

export function PolicyFields({
  form,
}: {
  form: ReturnType<typeof usePolicyForm>;
}) {
  const { t } = useT();
  return (
    <>
      <div className="row">
        <div className="field">
          <label>{t("Spend cap / period (tokens)")}</label>
          <input
            value={form.spendCapPerPeriod}
            onChange={(e) => form.setSpendCapPerPeriod(e.target.value)}
          />
        </div>
        <div className="field">
          <label>{t("Period duration (secs)")}</label>
          <input
            value={form.periodDuration}
            onChange={(e) => form.setPeriodDuration(e.target.value)}
          />
        </div>
      </div>
      <div className="row">
        <div className="field">
          <label>{t("Max amount / tx (tokens)")}</label>
          <input
            value={form.maxAmountPerTx}
            onChange={(e) => form.setMaxAmountPerTx(e.target.value)}
          />
        </div>
        <div className="field">
          <label>{t("Approval threshold (tokens)")}</label>
          <input
            value={form.approvalThreshold}
            onChange={(e) => form.setApprovalThreshold(e.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <label>{t("Human co-signer pubkey")}</label>
        <input
          value={form.humanCosigner}
          onChange={(e) => form.setHumanCosigner(e.target.value)}
        />
      </div>
      <div className="field">
        <label>
          {t("Allowlist (comma-separated destination owner pubkeys, max 10)")}
        </label>
        <input
          value={form.allowlist}
          onChange={(e) => form.setAllowlist(e.target.value)}
          placeholder={t("optional")}
        />
      </div>
      <div className="checkbox-row field">
        <input
          type="checkbox"
          id="allowlist-enabled"
          checked={form.allowlistEnabled}
          onChange={(e) => form.setAllowlistEnabled(e.target.checked)}
        />
        <label htmlFor="allowlist-enabled">{t("Enforce allowlist")}</label>
      </div>
    </>
  );
}
