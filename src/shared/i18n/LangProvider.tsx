import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { messages } from "./messages";

export type Lang = "zh" | "en";

const STORAGE_KEY = "wait-lang";


function resolveForLang(lang: Lang, key: string, params?: Record<string, string>): string {
  const entry = messages[key];
  if (!entry) return key;
  const value = entry[lang];
  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (_, k: string) => params[k] || `{${k}}`);
}

interface LangContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, params?: Record<string, string>) => string;
}

const LangContext = createContext<LangContextValue>({
  lang: "zh",
  setLang: () => {},
  t: (key, params) => resolveForLang("zh", key, params),
});

// eslint-disable-next-line react-refresh/only-export-components
export function useLang() {
  return useContext(LangContext);
}

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
    if (saved === "en" || saved === "zh") return saved;
    return "zh";
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);

  const setLang = useCallback((l: Lang) => setLangState(l), []);
  const t = useCallback((key: string, params?: Record<string, string>) => resolveForLang(lang, key, params), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return (
    <LangContext.Provider value={value}>
      {children}
    </LangContext.Provider>
  );
}
