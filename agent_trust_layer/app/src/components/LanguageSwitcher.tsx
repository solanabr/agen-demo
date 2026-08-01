import { useT, LANGS } from "../i18n";

export function LanguageSwitcher() {
  const { lang, setLang, t } = useT();
  return (
    <div
      role="group"
      aria-label={t("Language")}
      style={{
        display: "flex",
        border: "1px solid var(--hairline)",
        borderRadius: 100,
        padding: 2,
        gap: 2,
      }}
    >
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          title={l.name}
          aria-pressed={lang === l.code}
          onClick={() => setLang(l.code)}
          className="mono"
          style={{
            border: "none",
            borderRadius: 100,
            padding: "4px 9px",
            fontSize: 10.5,
            fontWeight: 600,
            cursor: "pointer",
            background: lang === l.code ? "var(--accent)" : "transparent",
            color: lang === l.code ? "#06140d" : "var(--muted)",
          }}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
