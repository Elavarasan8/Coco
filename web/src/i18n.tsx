import { createContext, useContext, useMemo, type ReactNode } from "react";
import strings from "./strings.json";

export type Lang = "en" | "ta";

const TABLE = strings as { en: Record<string, string>; ta: Record<string, string> };

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>) {
  const raw = TABLE[lang][key] ?? TABLE.en[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, name: string) => (vars[name] == null ? "" : String(vars[name])));
}

const LangCtx = createContext<{ lang: Lang; t: (key: string, vars?: Record<string, string | number>) => string }>({
  lang: "en",
  t: (key, vars) => translate("en", key, vars),
});

export function LanguageProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const value = useMemo(() => ({ lang, t: (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars) }), [lang]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export function useI18n() {
  return useContext(LangCtx);
}
