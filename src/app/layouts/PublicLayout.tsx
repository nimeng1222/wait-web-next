import { Gauge, Globe, Shield, SlidersHorizontal } from "lucide-react";
import { Suspense, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { useAppState } from "@/app/providers/AppStateProvider";
import { useRpc } from "@/app/providers/RpcProvider";
import { RPC2ConnectionState } from "@/shared/utils/rpc2";
import { BrandMark } from "@/shared/ui/BrandMark";
import { LoginCard } from "@/shared/ui/LoginCard";
import { RouteErrorBoundary } from "@/shared/ui/RouteErrorBoundary";
import { LoadingView } from "@/shared/ui/LoadingView";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { ThemeSwitcher } from "@/shared/ui/ThemeSwitcher";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";
import { lazyPage } from "@/app/router/lazyPage";

const OpenAIModelStatusDialog = lazyPage(
  () => import("@/domains/monitoring/components/OpenAIModelStatusDialog"),
  "OpenAIModelStatusDialog",
);

export function PublicLayout() {
  const { publicInfo, publicLoading, publicError, refreshPublicInfo, session, sessionLoading } = useAppState();
  const { connectionState } = useRpc();
  const { t, lang, setLang } = useLang();
  const location = useLocation();
  const [apiStatusOpen, setAPIStatusOpen] = useState(false);

  const sitename =
    typeof publicInfo?.sitename === "string" && publicInfo.sitename.trim()
      ? publicInfo.sitename
      : "wait-monitor";
  const isPrivateSite = !!publicInfo?.private_site;
  // review M7 / review-2026-12-10 W-L1: fail closed while /api/public is loading or failed,
  // and while private-site session status is still unresolved.
  const guardUnsettled =
    (publicLoading && !publicInfo) ||
    (sessionLoading && (!publicInfo || publicInfo.private_site === true));
  const publicUnavailable = !publicLoading && !publicInfo;

  const copy = {
    brandSubtitle: t("publicLayout.brandSubtitle"),
    admin: t("publicLayout.admin"),
    apiStatus: t("publicLayout.apiStatus"),
    privateSite: t("publicLayout.privateSite"),
    privateTitle: t("publicLayout.privateTitle"),
    privateDesc: t("publicLayout.privateDesc"),
    loadErrorTitle: t("publicLayout.loadErrorTitle"),
    loadErrorDesc: t("publicLayout.loadErrorDesc"),
    retry: t("errorBoundary.retry"),
    liveConnected: t("publicLayout.liveConnected"),
    liveReconnecting: t("publicLayout.liveReconnecting"),
    liveOffline: t("publicLayout.liveOffline"),
  };

  const isConnected = connectionState === RPC2ConnectionState.CONNECTED;
  const isReconnecting =
    connectionState === RPC2ConnectionState.RECONNECTING ||
    connectionState === RPC2ConnectionState.CONNECTING;
  const liveToneClass = isConnected
    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
    : isReconnecting
      ? "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
      : "border-destructive/30 bg-destructive/10 text-destructive";
  const liveLabel = isConnected
    ? copy.liveConnected
    : isReconnecting
      ? copy.liveReconnecting
      : copy.liveOffline;

  const navBtnClass =
    "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:border-foreground/20 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="wm-backdrop-grid absolute inset-0" />
        <div className="wm-backdrop-glow absolute inset-0" />
      </div>

      <header className="sticky top-0 z-50 border-b border-border/80 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              to="/"
              className="group flex min-w-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
            >
              <BrandMark size="md" className="transition-transform duration-200 group-hover:scale-[1.03]" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                    {sitename}
                  </span>
                </div>
                <div className="hidden text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground sm:block">
                  {copy.brandSubtitle}
                </div>
              </div>
            </Link>

            <span
              className={cn(
                "hidden items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium md:inline-flex",
                liveToneClass,
              )}
              title={`RPC2 · ${connectionState}`}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full bg-current",
                  isConnected && "wm-pulse-dot",
                )}
              />
              <span>{liveLabel}</span>
            </span>

            {isPrivateSite ? (
              <Badge variant="outline" className="hidden sm:inline-flex">
                <Shield className="h-3 w-3 text-primary" />
                {copy.privateSite}
              </Badge>
            ) : null}
          </div>

          <nav className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {!sessionLoading && session.logged_in ? (
              <button
                type="button"
                className={navBtnClass}
                onClick={() => setAPIStatusOpen(true)}
                onPointerEnter={() => void OpenAIModelStatusDialog.preload().catch(() => undefined)}
                onFocus={() => void OpenAIModelStatusDialog.preload().catch(() => undefined)}
                onTouchStart={() => void OpenAIModelStatusDialog.preload().catch(() => undefined)}
              >
                <Gauge className="h-3.5 w-3.5 text-primary" />
                <span>{copy.apiStatus}</span>
              </button>
            ) : null}

            <Link to="/admin" className={navBtnClass}>
              <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{copy.admin}</span>
            </Link>

            <button
              type="button"
              className={navBtnClass}
              onClick={() => setLang(lang === "zh" ? "en" : "zh")}
              aria-label={lang === "zh" ? "切换语言" : "Switch language"}
            >
              <Globe className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{lang === "zh" ? "中文" : "EN"}</span>
            </button>

            <ThemeSwitcher />
          </nav>
        </div>
      </header>

      {!sessionLoading && session.logged_in && apiStatusOpen ? (
        <Suspense fallback={<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" aria-busy="true" />}>
          <OpenAIModelStatusDialog open onClose={() => setAPIStatusOpen(false)} />
        </Suspense>
      ) : null}

      <main className="mx-auto max-w-[1440px] px-3 py-4 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:px-6 sm:py-5">
        {guardUnsettled ? (
          <div className="mx-auto max-w-2xl py-8">
            <LoadingView />
          </div>
        ) : publicUnavailable ? (
          <div className="mx-auto max-w-xl py-8">
            <Card className="border-border/80 bg-card">
              <CardHeader>
                <CardTitle className="text-xl">{copy.loadErrorTitle}</CardTitle>
                <CardDescription>{copy.loadErrorDesc}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                {publicError ? <AlertBanner variant="error">{publicError}</AlertBanner> : null}
                <div>
                  <Button type="button" variant="outline" onClick={() => void refreshPublicInfo()}>
                    {copy.retry}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : isPrivateSite && !session.logged_in ? (
          <div className="mx-auto max-w-2xl py-8">
            <LoginCard
              title={copy.privateTitle}
              description={copy.privateDesc}
              redirectTo={window.location.pathname + window.location.search}
            />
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
