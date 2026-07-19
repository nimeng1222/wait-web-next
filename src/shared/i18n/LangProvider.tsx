import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import zhMessages from "./messages.zh";

export type Lang = "zh" | "en";

type Messages = Record<string, string>;

const STORAGE_KEY = "wait-lang";

// 默认语言 zh 同步打包进入口 chunk，en 切到英文时再按需动态加载。
const loaders: Record<Lang, () => Promise<Messages>> = {
  zh: () => Promise.resolve(zhMessages),
  en: () => import("./messages.en").then((mod) => mod.default),
};

function readSavedLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === "en" || saved === "zh" ? saved : "zh";
}

function resolveMessage(messages: Messages | undefined, key: string, params?: Record<string, string>): string {
  const value = messages?.[key];
  if (value === undefined) return key;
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
  t: (key, params) => resolveMessage(zhMessages, key, params),
});

// eslint-disable-next-line react-refresh/only-export-components
export function useLang() {
  return useContext(LangContext);
}

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readSavedLang);
  const [messagesByLang, setMessagesByLang] = useState<Partial<Record<Lang, Messages>>>({ zh: zhMessages });

  const messages = messagesByLang[lang];

  // 持久化语言是 en 时，先加载 en 的 chunk 再渲染子树（加载期间保持 #root 占位）。
  useEffect(() => {
    if (messages) return;

    let cancelled = false;
    void loaders[lang]().then((loaded) => {
      if (cancelled) return;
      setMessagesByLang((prev) => (prev[lang] ? prev : { ...prev, [lang]: loaded }));
    });

    return () => {
      cancelled = true;
    };
  }, [lang, messages]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);

  // 切换语言时 await 对应 chunk 加载完成再更新 lang，避免渲染出 key 原文。
  const setLang = useCallback((l: Lang) => {
    void loaders[l]().then((loaded) => {
      setMessagesByLang((prev) => (prev[l] ? prev : { ...prev, [l]: loaded }));
      setLangState(l);
    });
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string>) => resolveMessage(messages, key, params),
    [messages],
  );
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  if (!messages) {
    return null;
  }

  return (
    <LangContext.Provider value={value}>
      {children}
    </LangContext.Provider>
  );
}
