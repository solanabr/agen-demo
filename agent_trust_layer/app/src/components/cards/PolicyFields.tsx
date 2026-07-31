import type { usePolicyForm } from "../../hooks/usePolicyForm";

export function PolicyFields({
  form,
}: {
  form: ReturnType<typeof usePolicyForm>;
}) {
  return (
    <>
      <div className="row">
        <div className="field">
          <label>Spend cap / period (tokens)</label>
          <input
            value={form.spendCapPerPeriod}
            onChange={(e) => form.setSpendCapPerPeriod(e.target.value)}
          />
        </div>
        <div className="field">
          <label>Period duration (secs)</label>
          <input
            value={form.periodDuration}
            onChange={(e) => form.setPeriodDuration(e.target.value)}
          />
        </div>
      </div>
      <div className="row">
        <div className="field">
          <label>Max amount / tx (tokens)</label>
          <input
            value={form.maxAmountPerTx}
            onChange={(e) => form.setMaxAmountPerTx(e.target.value)}
          />
        </div>
        <div className="field">
          <label>Approval threshold (tokens)</label>
          <input
            value={form.approvalThreshold}
            onChange={(e) => form.setApprovalThreshold(e.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <label>Human co-signer pubkey</label>
        <input
          value={form.humanCosigner}
          onChange={(e) => form.setHumanCosigner(e.target.value)}
        />
      </div>
      <div className="field">
        <label>
          Allowlist (comma-separated destination owner pubkeys, max 10)
        </label>
        <input
          value={form.allowlist}
          onChange={(e) => form.setAllowlist(e.target.value)}
          placeholder="optional"
        />
      </div>
      <div className="checkbox-row field">
        <input
          type="checkbox"
          id="allowlist-enabled"
          checked={form.allowlistEnabled}
          onChange={(e) => form.setAllowlistEnabled(e.target.checked)}
        />
        <label htmlFor="allowlist-enabled">Enforce allowlist</label>
      </div>
    </>
  );
}
