import { Activity, Gauge, Globe, Moon, Shield, Sun } from "lucide-react";
import { Suspense, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { useTheme } from "next-themes";
import { useAppState } from "@/app/providers/AppStateProvider";
import { LoginCard } from "@/shared/ui/LoginCard";
import { RouteErrorBoundary } from "@/shared/ui/RouteErrorBoundary";
import { LoadingView } from "@/shared/ui/LoadingView";
import { Badge } from "@/shared/ui/Badge";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";
import { lazyPage } from "@/app/router/lazyPage";

const OpenAIModelStatusDialog = lazyPage(() => import("@/domains/monitoring/components/OpenAIModelStatusDialog"), "OpenAIModelStatusDialog");

export function PublicLayout() {
  const { publicInfo, publicLoading, session, sessionLoading } = useAppState();
  const { resolvedTheme, setTheme } = useTheme();
  const { t, lang, setLang } = useLang();
  const location = useLocation();
  const [apiStatusOpen, setAPIStatusOpen] = useState(false);
  const sitename = typeof publicInfo?.sitename === "string" && publicInfo.sitename.trim() ? publicInfo.sitename : "wait-web-next";
  const isPrivateSite = !!publicInfo?.private_site;
  const isDark = resolvedTheme === "dark";
  // review M7：私有站守卫加载窗口。首帧场景 AppRouter 已有门控；这里覆盖的是
  // 挂载后的刷新窗口（私有站 401 → refreshSession、登录成功后的 refreshSession），
  // 此时 publicInfo/session 悬而未决，直接按旧值渲染会闪现错误内容。
  // 仅在守卫决策真正"悬而未决"时 gate（避免公开站首次渲染也要白等 session）。
  const guardUnsettled = publicLoading || (sessionLoading && publicInfo?.private_site === true);
  const copy = {
    brandSubtitle: t("publicLayout.brandSubtitle"),
    admin: t("publicLayout.admin"),
    apiStatus: t("publicLayout.apiStatus"),
    privateSite: t("publicLayout.privateSite"),
    light: t("publicLayout.light"),
    dark: t("publicLayout.dark"),
    toggleTheme: t("publicLayout.toggleTheme"),
    privateTitle: t("publicLayout.privateTitle"),
    privateDesc: t("publicLayout.privateDesc"),
  };

  const toggleTheme = () => {
    setTheme(isDark ? "light" : "dark");
  };

  const themeLabel = isDark ? copy.dark : copy.light;
  const ThemeIcon = isDark ? Sun : Moon;

  const themeButtonClass = cn(
    "inline-flex items-center gap-2 rounded-lg border px-2.5 py-2 text-sm font-medium transition-colors sm:px-3",
    isDark
      ? "border-border bg-secondary text-foreground hover:bg-secondary/80"
      : "border-border bg-background text-foreground hover:bg-secondary"
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(hsl(var(--color-border) / 0.18) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--color-border) / 0.18) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,hsl(221_83%_53%/.12),transparent_32%),linear-gradient(180deg,hsl(220_14%_96%)_0%,transparent_45%,hsl(220_14%_96%)_100%)] dark:bg-[radial-gradient(circle_at_top,hsl(217_91%_60%/.12),transparent_32%),linear-gradient(180deg,hsl(224_71%_4%)_0%,transparent_45%,hsl(224_71%_4%)_100%)]" />
      </div>

      <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/20">
              <Activity className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="min-w-0">
              <Link to="/" className="block truncate text-lg font-bold tracking-tight text-foreground">
                {sitename}
              </Link>
              <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted-foreground">{copy.brandSubtitle}</div>
            </div>
          </div>

          <nav className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            {!sessionLoading && session.logged_in ? (
              <button
                type="button"
                className={themeButtonClass}
                onClick={() => setAPIStatusOpen(true)}
                onPointerEnter={() => void OpenAIModelStatusDialog.preload().catch(() => undefined)}
                onFocus={() => void OpenAIModelStatusDialog.preload().catch(() => undefined)}
                onTouchStart={() => void OpenAIModelStatusDialog.preload().catch(() => undefined)}
              >
                <Gauge className="h-4 w-4" />
                <span>{copy.apiStatus}</span>
              </button>
            ) : null}
            <Link to="/admin" className={themeButtonClass}>
              {copy.admin}
            </Link>
            <button
              type="button"
              className={themeButtonClass}
              onClick={() => setLang(lang === "zh" ? "en" : "zh")}
              aria-label={lang === "zh" ? "切换语言" : "Switch language"}
            >
              <Globe className="h-4 w-4" />
              <span>{lang === "zh" ? "中文" : "EN"}</span>
            </button>
            {isPrivateSite ? (
              <Badge variant="outline" className="inline-flex">
                <Shield className="mr-1 h-3.5 w-3.5" />
                {copy.privateSite}
              </Badge>
            ) : null}
            <button type="button" className={themeButtonClass} onClick={toggleTheme} aria-label={copy.toggleTheme}>
              <ThemeIcon className="h-4 w-4" />
              <span>{themeLabel}</span>
            </button>
          </nav>
        </div>
      </header>

      {!sessionLoading && session.logged_in && apiStatusOpen ? (
        <Suspense fallback={<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" aria-busy="true" />}>
          <OpenAIModelStatusDialog open onClose={() => setAPIStatusOpen(false)} />
        </Suspense>
      ) : null}

      <main className="mx-auto max-w-[1400px] px-4 py-6 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:px-6 sm:py-8">
        {guardUnsettled ? (
          <div className="mx-auto max-w-2xl">
            <LoadingView />
          </div>
        ) : isPrivateSite && !session.logged_in ? (
          <div className="mx-auto max-w-2xl">
            <LoginCard title={copy.privateTitle} description={copy.privateDesc} redirectTo={window.location.pathname + window.location.search} />
          </div>
        ) : (
          <RouteErrorBoundary
            resetKey={location.pathname}
            copy={{
              title: t("errorBoundary.title"),
              description: t("errorBoundary.description"),
              retry: t("errorBoundary.retry"),
            }}
          >
            <Outlet />
          </RouteErrorBoundary>
        )}
      </main>
    </div>
  );
}
