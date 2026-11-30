import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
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
  t: (key, params) => resolveMessage(zhMessages, key, params),
});

// eslint-disable-next-line react-refresh/only-export-components
export function useLang() {
  return useContext(LangContext);
}

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readSavedLang);
  const [messagesByLang, setMessagesByLang] = useState<Partial<Record<Lang, Messages>>>({ zh: zhMessages });
  // review-2026-11-30 P3: sequence guard prevents out-of-order setLang completions.
  const langSeqRef = useRef(0);

  const messages = messagesByLang[lang];

  // 持久化语言是 en 时，先加载 en 的 chunk 再渲染子树（加载期间保持 #root 占位）。
  useEffect(() => {
    if (messages) return;

    let cancelled = false;
    const seq = ++langSeqRef.current;
    // review-2026-11-30 P3: catch dynamic import failure and fall back to zhMessages so the app never stays blank.
    void loaders[lang]()
      .then((loaded) => {
        if (cancelled || seq !== langSeqRef.current) return;
        setMessagesByLang((prev) => (prev[lang] ? prev : { ...prev, [lang]: loaded }));
      })
      .catch(() => {
        if (cancelled || seq !== langSeqRef.current) return;
        setLangState("zh");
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
    void loaders[l]()
      .then((loaded) => {
        if (seq !== langSeqRef.current) return;
        setMessagesByLang((prev) => (prev[l] ? prev : { ...prev, [l]: loaded }));
        setLangState(l);
      })
      .catch(() => {
        if (seq !== langSeqRef.current) return;
        setMessagesByLang((prev) => (prev.zh ? prev : { ...prev, zh: zhMessages }));
        setLangState("zh");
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
