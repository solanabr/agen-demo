import { useState } from "react";
import { copyToClipboard } from "../lib/format";
import { GUIDE_INTRO, GUIDE_STEPS, phaseColor, type GuideStep } from "./steps";
import { useT } from "../i18n";

export function GuideApp() {
  const { t } = useT();
  return (
    <div style={{ maxWidth: 820 }}>
      <div
        className="card"
        style={{ borderRadius: 18, padding: "24px 26px", marginBottom: 22 }}
      >
        <h2 style={{ margin: "0 0 10px", fontSize: 20 }}>
          {t("How we built Agen")}
        </h2>
        <p
          className="muted"
          style={{ fontSize: 13.5, lineHeight: 1.6, margin: 0 }}
        >
          {t(GUIDE_INTRO)}
        </p>
        <p className="muted" style={{ fontSize: 12, margin: "12px 0 0" }}>
          {t("Distilled from the build journal at")}{" "}
          <span className="mono" style={{ color: "var(--text)" }}>
            docs/BUILD-JOURNAL.md
          </span>
          .
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column" }}>
        {GUIDE_STEPS.map((step, i) => (
          <StepRow
            key={i}
            index={i + 1}
            step={step}
            last={i === GUIDE_STEPS.length - 1}
          />
        ))}
      </div>

      <div
        className="muted"
        style={{ fontSize: 11.5, marginTop: 20, textAlign: "center" }}
      >
        {t(
          "Workshop transcripts coming soon — these are the reconstructed prompts.",
        )}
      </div>
    </div>
  );
}

function StepRow({
  index,
  step,
  last,
}: {
  index: number;
  step: GuideStep;
  last: boolean;
}) {
  const { t } = useT();
  const color = phaseColor(step.phase);
  return (
    <div style={{ display: "flex", gap: 16, alignItems: "stretch" }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        <div
          className="tnum"
          style={{
            width: 34,
            height: 34,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 14,
            fontWeight: 700,
            color,
            background: "var(--surface)",
            border: `1px solid ${color}`,
          }}
        >
          {index}
        </div>
        {!last && (
          <div
            style={{
              flex: 1,
              width: 2,
              background: "var(--hairline)",
              margin: "4px 0",
            }}
          />
        )}
      </div>

      <div
        className="card"
        style={{
          borderRadius: 16,
          padding: 20,
          marginBottom: 16,
          flex: 1,
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 8,
            flexWrap: "wrap",
          }}
        >
          <span className="pill" style={{ color, borderColor: `${color}55` }}>
            {t(step.phase)}
          </span>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 650 }}>
            {t(step.title)}
          </h3>
        </div>

        <p
          className="muted"
          style={{ fontSize: 13, lineHeight: 1.6, margin: "0 0 14px" }}
        >
          {t(step.story)}
        </p>

        <PromptBlock prompt={step.prompt} />

        <div
          style={{
            marginTop: 14,
            padding: "10px 12px",
            borderRadius: 8,
            borderLeft: "3px solid var(--accent)",
            background: "rgba(20, 241, 149, 0.06)",
            fontSize: 12.5,
            lineHeight: 1.55,
          }}
        >
          <span
            style={{
              color: "var(--accent)",
              fontWeight: 650,
              fontSize: 11,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            {t("Tip")}
          </span>
          <div style={{ marginTop: 3 }}>{t(step.tip)}</div>
        </div>
      </div>
    </div>
  );
}

function PromptBlock({ prompt }: { prompt: string }) {
  const { t, lang } = useT();
  const [copied, setCopied] = useState(false);

  const copy = () => {
    copyToClipboard(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div>
      {lang !== "en" && (
        <div
          className="muted"
          style={{ fontSize: 10.5, marginBottom: 5, fontStyle: "italic" }}
        >
          {t("prompt in English — paste as-is")}
        </div>
      )}
      <div
        style={{
          background: "var(--ink)",
          border: "1px solid var(--hairline)",
          borderRadius: 8,
          padding: "12px 14px",
          display: "flex",
          gap: 10,
          alignItems: "flex-start",
        }}
      >
        <span
          className="mono"
          aria-hidden
          style={{ color: "var(--accent)", fontSize: 12.5, lineHeight: 1.6 }}
        >
          {">"}
        </span>
        <p
          className="mono"
          style={{
            margin: 0,
            flex: 1,
            fontSize: 12.5,
            lineHeight: 1.6,
            color: "var(--text)",
            whiteSpace: "pre-wrap",
            minWidth: 0,
          }}
        >
          {prompt}
        </p>
        <button
          type="button"
          onClick={copy}
          title={t("Copy prompt")}
          className="mono"
          style={{
            flexShrink: 0,
            background: "none",
            border: "1px solid var(--hairline)",
            borderRadius: 6,
            color: copied ? "var(--accent)" : "var(--muted)",
            fontSize: 10.5,
            padding: "3px 8px",
            cursor: "pointer",
          }}
        >
          {copied ? t("copied") : t("copy")}
        </button>
      </div>
    </div>
  );
}
