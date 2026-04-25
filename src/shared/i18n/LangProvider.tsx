import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Lang = "zh" | "en";

const STORAGE_KEY = "wait-lang";

const dict: Record<string, Record<Lang, string>> = {
  "admin.title": { zh: "管理后台", en: "Admin Panel" },
  "admin.subtitle": { zh: "当前账号：{username}。后台页面已切换到统一的新设计语言。", en: "Logged in as {username}. Unified admin design." },
  "admin.nav.servers": { zh: "服务器", en: "Servers" },
  "admin.nav.sessions": { zh: "会话管理", en: "Sessions" },
  "admin.nav.account": { zh: "账户", en: "Account" },
  "admin.nav.latency": { zh: "延迟监测", en: "Latency" },
  "admin.nav.subscription": { zh: "订阅续费管理", en: "Subscription" },
  "admin.nav.settings": { zh: "设置", en: "Settings" },
  "admin.nav.settings.site": { zh: "站点", en: "Site" },
  "admin.nav.settings.theme": { zh: "主题", en: "Theme" },
  "admin.nav.settings.login": { zh: "登录", en: "Login" },
  "admin.nav.settings.notification": { zh: "通知", en: "Notification" },
  "admin.nav.settings.general": { zh: "通用", en: "General" },
  "admin.nav.notifications": { zh: "通知", en: "Notifications" },
  "admin.nav.notifications.telegram": { zh: "Telegram", en: "Telegram" },
  "admin.nav.notifications.webhook": { zh: "Webhook", en: "Webhook" },
  "admin.nav.notifications.email": { zh: "邮件", en: "Email" },
  "admin.nav.exec": { zh: "远程执行", en: "Remote Exec" },
  "admin.nav.logs": { zh: "操作日志", en: "Logs" },
  "admin.nav.theme": { zh: "主题管理", en: "Theme Mgmt" },
  "admin.nav.about": { zh: "关于", en: "About" },
  "admin.nav.home": { zh: "主页", en: "Home" },
  "admin.nav.logout": { zh: "退出登录", en: "Logout" },
  "admin.breadcrumb.admin": { zh: "Admin", en: "Admin" },
  "admin.breadcrumb.dashboard": { zh: "仪表盘", en: "Dashboard" },
  "admin.breadcrumb.sessions": { zh: "会话管理", en: "Sessions" },
  "admin.breadcrumb.account": { zh: "账户", en: "Account" },
  "admin.breadcrumb.latency": { zh: "延迟监测", en: "Latency Monitoring" },
  "admin.breadcrumb.subscription": { zh: "订阅续费管理", en: "Billing Management" },
  "admin.breadcrumb.settings": { zh: "设置", en: "Settings" },
  "admin.breadcrumb.notifications": { zh: "通知", en: "Notifications" },
  "admin.breadcrumb.exec": { zh: "远程执行", en: "Remote Execution" },
  "admin.breadcrumb.logs": { zh: "操作日志", en: "Operation Logs" },
  "admin.breadcrumb.theme": { zh: "主题管理", en: "Theme Management" },
  "admin.breadcrumb.about": { zh: "关于", en: "System Info" },
  "admin.site": { zh: "站点", en: "Site" },
  "admin.theme": { zh: "主题管理", en: "Theme Management" },
  "admin.login": { zh: "登录", en: "Login" },
  "admin.notification": { zh: "通知", en: "Notification" },
  "admin.general": { zh: "通用", en: "General" },
  "admin.email": { zh: "邮件", en: "Email" },
};

function resolve(key: string, params?: Record<string, string>): string {
  const entry = dict[key];
  if (!entry) return key;
  const value = entry[currentLang];
  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (_, k: string) => params[k] || `{${k}}`);
}

let currentLang: Lang = "zh";

interface LangContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, params?: Record<string, string>) => string;
}

const LangContext = createContext<LangContextValue>({
  lang: "zh",
  setLang: () => {},
  t: resolve,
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
    currentLang = lang;
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);

  const setLang = useCallback((l: Lang) => setLangState(l), []);

  return (
    <LangContext.Provider value={{ lang, setLang, t: resolve }}>
      {children}
    </LangContext.Provider>
  );
}
