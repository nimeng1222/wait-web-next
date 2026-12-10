import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type Lang = "zh" | "en";

type Messages = Record<string, string>;

const STORAGE_KEY = "wait-lang";

// review-2026-12-10: dynamically import BOTH zh and en dictionaries so neither 66 KB
// payload is eagerly bundled into the main entry chunk for visitors of the other language.
const loaders: Record<Lang, () => Promise<Messages>> = {
  zh: () => import("./messages.zh").then((mod) => mod.default),
  en: () => import("./messages.en").then((mod) => mod.default),
};

const loadedMessagesCache: Partial<Record<Lang, Messages>> = {};
const inflightLoaders: Partial<Record<Lang, Promise<Messages>>> = {};

function loadLocaleMessages(lang: Lang): Promise<Messages> {
  const cached = loadedMessagesCache[lang];
  if (cached) {
    return Promise.resolve(cached);
  }
  const existing = inflightLoaders[lang];
  if (existing) {
    return existing;
  }
  const promise = loaders[lang]()
    .then((messages) => {
      loadedMessagesCache[lang] = messages;
      delete inflightLoaders[lang];
      return messages;
    })
    .catch((error) => {
      delete inflightLoaders[lang];
      throw error;
    });
  inflightLoaders[lang] = promise;
  return promise;
}

function readSavedLang(): Lang {
  // 隐私模式 / Safari 限制 / file:// 协议下 localStorage 访问会抛 SecurityError。
  // LangProvider 位于唯一的 AppErrorBoundary 之外（main.tsx 无外层 boundary），
  // 这里抛错会让整个应用白屏且无法恢复（review-P0 #7）。所有 localStorage 访问都用 try-catch。
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "en" || saved === "zh" ? saved : "zh";
  } catch {
    return "zh";
  }
}

function persistLang(lang: Lang): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // 写入失败（隐私模式 / 配额满 / 禁用）不影响当次会话的语言切换。
  }
}

function resolveMessage(messages: Messages | undefined, key: string, params?: Record<string, string>): string {
  const value = messages?.[key];
  if (value === undefined) {
    // dev 期告警缺失 key（review-P3 #52）：原实现静默返回 key 本身，
    // 开发时不容易发现漏配的 key（用户直接看到 home.card.foo 原文）。
    // 生产构建时 import.meta.env.DEV 会被 vite 静态替换为 false，告警代码零开销。
    if (import.meta.env.DEV) {
      // 控制台 warn 一次，避免同一 key 刷屏（用 Set 去重）。
      if (!warnedMissingKeys.has(key)) {
        warnedMissingKeys.add(key);
        console.warn(`[i18n] missing key: ${key}`);
      }
    }
    return key;
  }
  if (!params) return value;
  // review-2026-11-30 P3: check Object.hasOwn so empty string "" params are interpolated properly.
  return value.replace(/\{(\w+)\}/g, (_, k: string) => (Object.hasOwn(params, k) ? String(params[k]) : `{${k}}`));
}

// 已告警过的缺失 key，避免同一 key 在 dev 期反复刷屏。
const warnedMissingKeys = new Set<string>();

interface LangContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, params?: Record<string, string>) => string;
}

const LangContext = createContext<LangContextValue>({
  lang: "zh",
  setLang: () => {},
  t: (key, params) => resolveMessage(loadedMessagesCache.zh, key, params),
});

// eslint-disable-next-line react-refresh/only-export-components
export function primeLangMessages(lang: Lang, messages: Messages) {
  loadedMessagesCache[lang] = messages;
}

// eslint-disable-next-line react-refresh/only-export-components
export function resetLangMessagesForTest() {
  delete loadedMessagesCache.zh;
  delete loadedMessagesCache.en;
  delete inflightLoaders.zh;
  delete inflightLoaders.en;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLang() {
  return useContext(LangContext);
}

// Kick off loading the active locale immediately on module evaluation in browsers
// so the single needed dictionary chunk fetches in parallel with app boot.
if (typeof window !== "undefined" && !import.meta.env.VITEST) {
  const initial = readSavedLang();
  void loadLocaleMessages(initial).catch(() => undefined);
}

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readSavedLang);
  const [messagesByLang, setMessagesByLang] = useState<Partial<Record<Lang, Messages>>>(() => ({
    ...(loadedMessagesCache.zh ? { zh: loadedMessagesCache.zh } : {}),
    ...(loadedMessagesCache.en ? { en: loadedMessagesCache.en } : {}),
  }));
  // review-2026-11-30 P3: sequence guard prevents out-of-order setLang completions.
  const langSeqRef = useRef(0);

  const messages = messagesByLang[lang] ?? loadedMessagesCache[lang];

  // 首次渲染时加载当前激活语言的词典 chunk，加载期间保持 #root 占位，不把另一语种打进主包。
  useEffect(() => {
    if (messages) return;

    let cancelled = false;
    const seq = ++langSeqRef.current;
    const fallbackLang: Lang = lang === "en" ? "zh" : "en";

    void loadLocaleMessages(lang)
      .then((loaded) => {
        if (cancelled || seq !== langSeqRef.current) return;
        setMessagesByLang((prev) => (prev[lang] ? prev : { ...prev, [lang]: loaded }));
      })
      .catch(() => {
        if (cancelled || seq !== langSeqRef.current) return;
        void loadLocaleMessages(fallbackLang)
          .then((fallbackLoaded) => {
            if (cancelled || seq !== langSeqRef.current) return;
            setMessagesByLang((prev) => ({ ...prev, [fallbackLang]: fallbackLoaded }));
            setLangState(fallbackLang);
          })
          .catch(() => {
            if (cancelled || seq !== langSeqRef.current) return;
            // Never stay blank permanently if both dynamic imports fail offline.
            setMessagesByLang((prev) => ({ ...prev, [lang]: {} }));
          });
      });

    return () => {
      cancelled = true;
    };
  }, [lang, messages]);

  useEffect(() => {
    persistLang(lang);
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);

  // 切换语言时 await 对应 chunk 加载完成再更新 lang，避免渲染出 key 原文。
  const setLang = useCallback((l: Lang) => {
    const seq = ++langSeqRef.current;
    void loadLocaleMessages(l)
      .then((loaded) => {
        if (seq !== langSeqRef.current) return;
        setMessagesByLang((prev) => (prev[l] ? prev : { ...prev, [l]: loaded }));
        setLangState(l);
      })
      .catch(() => {
        if (seq !== langSeqRef.current) return;
        const fallback = loadedMessagesCache.zh;
        if (fallback) {
          setMessagesByLang((prev) => (prev.zh ? prev : { ...prev, zh: fallback }));
          setLangState("zh");
        }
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
