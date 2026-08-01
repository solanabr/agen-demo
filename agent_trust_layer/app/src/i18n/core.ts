import { createContext, useContext } from "react";
import type { Lang, NamespaceDict } from "./types";
import { common } from "./dicts/common";
import { explorer } from "./dicts/explorer";
import { studio } from "./dicts/studio";
import { guide } from "./dicts/guide";
import { advanced } from "./dicts/advanced";

const NAMESPACES: NamespaceDict[] = [common, explorer, studio, guide, advanced];

function merge(pick: (d: NamespaceDict) => Record<string, string>) {
  return NAMESPACES.reduce<Record<string, string>>(
    (acc, d) => Object.assign(acc, pick(d)),
    {},
  );
}

// English is the key; only pt/es need lookup tables.
export const TABLES: Record<Exclude<Lang, "en">, Record<string, string>> = {
  pt: merge((d) => d.pt),
  es: merge((d) => d.es),
};

export const STORAGE_KEY = "agen.lang";

export function detectLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "pt" || stored === "es") return stored;
  } catch {
    /* SSR / privacy mode */
  }
  const nav =
    (typeof navigator !== "undefined" && navigator.language?.toLowerCase()) ||
    "";
  if (nav.startsWith("pt")) return "pt";
  if (nav.startsWith("es")) return "es";
  return "en";
}

export type TranslateFn = (
  en: string,
  vars?: Record<string, string | number>,
) => string;

export interface LangContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: TranslateFn;
}

export const LangContext = createContext<LangContextValue | null>(null);

export function useT(): LangContextValue {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useT must be used within LanguageProvider");
  return ctx;
}

/** Convenience accessor for just the current locale + setter. */
export function useLocale(): { lang: Lang; setLang: (l: Lang) => void } {
  const { lang, setLang } = useT();
  return { lang, setLang };
}
