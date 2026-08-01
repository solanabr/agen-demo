export type Lang = "en" | "pt" | "es";

export const LANGS: { code: Lang; label: string; name: string }[] = [
  { code: "en", label: "EN", name: "English" },
  { code: "pt", label: "PT", name: "Português" },
  { code: "es", label: "ES", name: "Español" },
];

/** Per-namespace translations. English is the key, so a missing entry falls
 * back to the English source string — the app is never left blank. */
export interface NamespaceDict {
  pt: Record<string, string>;
  es: Record<string, string>;
}
