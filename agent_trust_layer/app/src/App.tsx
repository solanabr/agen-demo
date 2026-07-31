import { useState } from "react";
import { MintProvider } from "./context/MintContext";
import { WalletBar } from "./components/WalletBar";
import { AdvancedPanel } from "./AdvancedPanel";
import { StudioApp } from "./studio/StudioApp";
import { ExplorerApp } from "./explorer/ExplorerApp";
import { GuideApp } from "./guide/GuideApp";
import { PROGRAM_ID, explorerAddr } from "./lib/constants";
import { Addr } from "./components/Addr";

type Mode = "studio" | "explore" | "guide" | "advanced";

function App() {
  // Explore is the landing view: it's fully wallet-less (read-only program via
  // useReadOnlyProgram), so first paint shows live network state for everyone.
  const [mode, setMode] = useState<Mode>("explore");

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
                trust layer for AI agents · devnet
              </span>
            </div>
            {mode === "advanced" && (
              <div
                className="mono muted"
                style={{ fontSize: 10.5, marginTop: 4 }}
              >
                program{" "}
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
            <WalletBar />
          </div>
        </header>

        {mode === "studio" && <StudioApp />}
        {mode === "explore" && <ExplorerApp />}
        {mode === "guide" && <GuideApp />}
        {mode === "advanced" && <AdvancedPanel />}
      </div>
    </MintProvider>
  );
}

function ModeToggle({
  mode,
  onChange,
}: {
  mode: Mode;
  onChange: (m: Mode) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="View mode"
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
            ? "Simple"
            : m === "explore"
              ? "Explore"
              : m === "guide"
                ? "How we built it"
                : "Advanced"}
        </button>
      ))}
    </div>
  );
}

export default App;
