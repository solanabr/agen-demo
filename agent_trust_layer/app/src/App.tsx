import { Suspense, lazy, useState } from "react";
import { MintProvider } from "./context/MintContext";
import { ExplorerApp } from "./explorer/ExplorerApp";
import { PROGRAM_ID, explorerAddr } from "./lib/constants";
import { Addr } from "./components/Addr";
import { LanguageSwitcher } from "./components/LanguageSwitcher";
import { useT } from "./i18n";

// Explore is the landing view (eager); the rest split into their own chunks —
// Studio drags in the wallet-adapter signing surface, so it benefits most.
const StudioApp = lazy(() =>
  import("./studio/StudioApp").then((m) => ({ default: m.StudioApp })),
);
// WalletBar pulls the wallet-adapter-react-ui button/modal — keep it out of the
// landing chunk since the Explore landing view needs no wallet.
const WalletBar = lazy(() =>
  import("./components/WalletBar").then((m) => ({ default: m.WalletBar })),
);
const GuideApp = lazy(() =>
  import("./guide/GuideApp").then((m) => ({ default: m.GuideApp })),
);
const AdvancedPanel = lazy(() =>
  import("./AdvancedPanel").then((m) => ({ default: m.AdvancedPanel })),
);

type Mode = "studio" | "explore" | "guide" | "advanced";

function App() {
  // Explore is the landing view: it's fully wallet-less (read-only program via
  // useReadOnlyProgram), so first paint shows live network state for everyone.
  const [mode, setMode] = useState<Mode>("explore");
  const { t } = useT();

  return (
    <MintProvider>
      <div
        style={{ maxWidth: 1400, margin: "0 auto", padding: "20px 24px 60px" }}
      >
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingBottom: 16,
            borderBottom: "1px solid var(--hairline)",
            marginBottom: 20,
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span
                style={{
                  fontFamily: "var(--mono)",
                  fontWeight: 700,
                  fontSize: 18,
                  background:
                    "linear-gradient(90deg, var(--accent), var(--violet))",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  color: "transparent",
                }}
              >
                Agen
              </span>
              <span className="muted" style={{ fontSize: 12 }}>
                {t("trust layer for AI agents · devnet")}
              </span>
              <a
                href="https://github.com/solanabr/agen-demo"
                target="_blank"
                rel="noreferrer"
                className="mono muted"
                style={{ fontSize: 11, textDecoration: "none" }}
              >
                GitHub ↗
              </a>
            </div>
            {mode === "advanced" && (
              <div
                className="mono muted"
                style={{ fontSize: 10.5, marginTop: 4 }}
              >
                {t("program")}{" "}
                <a
                  href={explorerAddr(PROGRAM_ID.toBase58())}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Addr value={PROGRAM_ID.toBase58()} chars={6} />
                </a>
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              flexWrap: "wrap",
              gap: 16,
            }}
          >
            <ModeToggle mode={mode} onChange={setMode} />
            <LanguageSwitcher />
            <Suspense fallback={<WalletBarFallback />}>
              <WalletBar />
            </Suspense>
          </div>
        </header>

        {mode === "explore" && <ExplorerApp />}
        {mode !== "explore" && (
          <Suspense fallback={<ModeLoading />}>
            {mode === "studio" && <StudioApp />}
            {mode === "guide" && <GuideApp />}
            {mode === "advanced" && <AdvancedPanel />}
          </Suspense>
        )}
      </div>
    </MintProvider>
  );
}

function WalletBarFallback() {
  // Reserve the WalletMultiButton's footprint so the header doesn't jump when
  // the lazy wallet chunk resolves.
  return (
    <div
      aria-hidden
      style={{
        height: 36,
        width: 148,
        borderRadius: 8,
        background: "var(--surface)",
        border: "1px solid var(--hairline)",
      }}
    />
  );
}

function ModeLoading() {
  const { t } = useT();
  return (
    <div
      className="muted"
      style={{ textAlign: "center", padding: "80px 20px", fontSize: 13 }}
    >
      {t("Loading…")}
    </div>
  );
}

function ModeToggle({
  mode,
  onChange,
}: {
  mode: Mode;
  onChange: (m: Mode) => void;
}) {
  const { t } = useT();
  return (
    <div
      role="tablist"
      aria-label={t("View mode")}
      style={{
        display: "flex",
        border: "1px solid var(--hairline)",
        borderRadius: 100,
        padding: 2,
        gap: 2,
      }}
    >
      {(["studio", "explore", "guide", "advanced"] as const).map((m) => (
        <button
          key={m}
          role="tab"
          aria-selected={mode === m}
          type="button"
          onClick={() => onChange(m)}
          style={{
            border: "none",
            borderRadius: 100,
            padding: "5px 14px",
            fontSize: 11.5,
            fontWeight: 600,
            cursor: "pointer",
            background: mode === m ? "var(--accent)" : "transparent",
            color: mode === m ? "#06140d" : "var(--muted)",
          }}
        >
          {m === "studio"
            ? t("Simple")
            : m === "explore"
              ? t("Explore")
              : m === "guide"
                ? t("How we built it")
                : t("Advanced")}
        </button>
      ))}
    </div>
  );
}

export default App;
