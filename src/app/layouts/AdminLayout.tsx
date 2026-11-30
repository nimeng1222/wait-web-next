import {
  Activity,
  ArrowLeft,
  Bell,
  BellRing,
  FolderCog,
  Globe,
  Home,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Logs,
  Menu,
  MonitorSmartphone,
  PackageOpen,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Route,
  Settings,
  ShieldAlert,
  Sliders,
  UserCircle2,
  Waves,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { useEffect, useRef, useState } from "react";
import { useAppState } from "@/app/providers/AppStateProvider";
import { BrandMark } from "@/shared/ui/BrandMark";
import { LoginCard } from "@/shared/ui/LoginCard";
import { RouteErrorBoundary } from "@/shared/ui/RouteErrorBoundary";
import { Button } from "@/shared/ui/Button";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { ThemeSwitcher } from "@/shared/ui/ThemeSwitcher";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { useLocalStorageState } from "@/shared/utils/storage";
import { useMediaQuery } from "@/shared/utils/useMediaQuery";

type NavItem = {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  exact?: boolean;
};

type NavGroup = {
  id: string;
  labelKey: string;
  items: readonly NavItem[];
};

const navGroups: readonly NavGroup[] = [
  {
    id: "infra",
    labelKey: "adminLayout.group.infra",
    items: [
      { to: "/admin", labelKey: "admin.nav.servers", icon: MonitorSmartphone, exact: true },
      { to: "/admin/ping", labelKey: "admin.nav.latency", icon: Activity },
      { to: "/admin/monitoring", labelKey: "admin.nav.monitoring", icon: Radar },
      { to: "/admin/incidents", labelKey: "admin.nav.incidents", icon: ShieldAlert },
      { to: "/admin/subscription", labelKey: "admin.nav.subscription", icon: PackageOpen },
    ],
  },
  {
    id: "notifications",
    labelKey: "adminLayout.group.notifications",
    items: [
      { to: "/admin/settings/notification", labelKey: "admin.nav.notifications.settings", icon: Bell },
      { to: "/admin/notification/offline", labelKey: "admin.nav.notifications.offline", icon: WifiOff },
      { to: "/admin/notification/load", labelKey: "admin.nav.notifications.load", icon: BellRing },
      { to: "/admin/notification/channels", labelKey: "admin.nav.notifications.channels", icon: Route },
    ],
  },
  {
    id: "system",
    labelKey: "adminLayout.group.system",
    items: [
      { to: "/admin/settings/site", labelKey: "admin.nav.settings.site", icon: Globe },
      { to: "/admin/settings/theme", labelKey: "admin.nav.settings.theme", icon: Palette },
      { to: "/admin/settings/sign-on", labelKey: "admin.nav.settings.login", icon: KeyRound },
      { to: "/admin/settings/general", labelKey: "admin.nav.settings.general", icon: Sliders },
      { to: "/admin/theme_managed", labelKey: "admin.nav.theme", icon: FolderCog },
      { to: "/admin/sessions", labelKey: "admin.nav.sessions", icon: Waves },
      { to: "/admin/account", labelKey: "admin.nav.account", icon: UserCircle2 },
      { to: "/admin/logs", labelKey: "admin.nav.logs", icon: Logs },
      { to: "/admin/about", labelKey: "admin.nav.about", icon: LayoutDashboard },
    ],
  },
] as const;

const settingsTabs = [
  { to: "/admin/settings/site", labelKey: "admin.nav.settings.site" },
  { to: "/admin/settings/theme", labelKey: "admin.nav.settings.theme" },
  { to: "/admin/settings/sign-on", labelKey: "admin.nav.settings.login" },
  { to: "/admin/settings/notification", labelKey: "admin.nav.settings.notification" },
  { to: "/admin/settings/general", labelKey: "admin.nav.settings.general" },
] as const;

const notificationTabs = [
  { to: "/admin/settings/notification", labelKey: "admin.nav.notifications.settings" },
  { to: "/admin/notification/offline", labelKey: "admin.nav.notifications.offline" },
  { to: "/admin/notification/load", labelKey: "admin.nav.notifications.load" },
  { to: "/admin/notification/channels", labelKey: "admin.nav.notifications.channels" },
] as const;

function getBreadcrumb(path: string, t: (key: string) => string) {
  if (path === "/admin") return { main: t("admin.breadcrumb.admin"), sub: t("admin.breadcrumb.dashboard") };
  if (path === "/admin/servers" || path === "/admin/") return { main: t("admin.breadcrumb.admin"), sub: t("admin.nav.servers") };
  if (path === "/admin/sessions") return { main: t("admin.breadcrumb.admin"), sub: t("admin.breadcrumb.sessions") };
  if (path === "/admin/account") return { main: t("admin.breadcrumb.admin"), sub: t("admin.breadcrumb.account") };
  if (path === "/admin/ping") return { main: t("admin.breadcrumb.admin"), sub: t("admin.breadcrumb.latency") };
  if (path === "/admin/monitoring") return { main: t("admin.breadcrumb.admin"), sub: t("admin.breadcrumb.monitoring") };
  if (path === "/admin/incidents") return { main: t("admin.breadcrumb.admin"), sub: t("admin.breadcrumb.incidents") };
  if (path === "/admin/subscription") return { main: t("admin.breadcrumb.subscription"), sub: t("admin.breadcrumb.subscription") };
  if (path.startsWith("/admin/notification")) {
    const sub = path.split("/").pop();
    const labelMap: Record<string, string> = {
      offline: "admin.nav.notifications.offline",
      load: "admin.nav.notifications.load",
      channels: "admin.nav.notifications.channels",
      general: "admin.general",
    };
    return { main: t("admin.breadcrumb.notifications"), sub: t(labelMap[sub || ""] || "admin.breadcrumb.notifications") };
  }
  if (path.startsWith("/admin/settings")) {
    const sub = path.split("/").pop();
    const labelMap: Record<string, string> = {
      site: "admin.site",
      theme: "admin.theme",
      "sign-on": "admin.login",
      notification: "admin.notification",
      general: "admin.general",
    };
    return { main: t("admin.breadcrumb.settings"), sub: t(labelMap[sub || ""] || "admin.breadcrumb.settings") };
  }
  if (path === "/admin/logs") return { main: t("admin.breadcrumb.admin"), sub: t("admin.breadcrumb.logs") };
  if (path === "/admin/theme_managed") return { main: t("admin.breadcrumb.theme"), sub: t("admin.breadcrumb.theme") };
  if (path === "/admin/about") return { main: t("admin.breadcrumb.about"), sub: t("admin.breadcrumb.about") };
  return { main: t("admin.breadcrumb.admin"), sub: "" };
}

export function AdminLayout() {
  const { session, logout, publicInfo } = useAppState();
  const location = useLocation();
  const navigate = useNavigate();
  const { t, lang, setLang } = useLang();
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useLocalStorageState<boolean>("admin:sidebar-collapsed", false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [logoutPending, setLogoutPending] = useState(false);
  const sitename =
    typeof publicInfo?.sitename === "string" && publicInfo.sitename.trim()
      ? publicInfo.sitename
      : "wait-monitor";

  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => deferEffectTask(() => setSidebarOpen(false)), [location.pathname]);

  // 移动端抽屉收起前，如果焦点还停在内部，先还给顶栏菜单按钮（review-2026-07-26 复审）。
  useEffect(() => {
    if (isDesktop || sidebarOpen) {
      return;
    }
    const active = document.activeElement as HTMLElement | null;
    if (active && sidebarRef.current?.contains(active)) {
      menuButtonRef.current?.focus();
    }
  }, [isDesktop, sidebarOpen]);

  const navigateFromSidebar = (to: string) => {
    setSidebarOpen(false);
    navigate(to);
  };

  const isActive = (item: NavItem) => {
    if (item.exact) {
      return location.pathname === item.to || location.pathname === `${item.to}/`;
    }
    return location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
  };

  const breadcrumb = getBreadcrumb(location.pathname, t);
  const isNotificationRoute =
    location.pathname.startsWith("/admin/notification") ||
    location.pathname === "/admin/settings/notification";
  const isSettingsRoute =
    location.pathname.startsWith("/admin/settings") &&
    location.pathname !== "/admin/settings/notification";
  const subNavChildren = isNotificationRoute
    ? notificationTabs
    : isSettingsRoute
      ? settingsTabs
      : [];

  async function handleLogout() {
    if (logoutPending) return;
    setLogoutPending(true);
    setLogoutError(null);
    try {
      await logout();
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : t("admin.nav.logout"));
    } finally {
      setLogoutPending(false);
    }
  }

  if (!session.logged_in) {
    return (
      <div className="relative min-h-screen bg-background text-foreground">
        <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div className="wm-backdrop-grid absolute inset-0" />
          <div className="wm-backdrop-glow absolute inset-0" />
        </div>
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            {t("admin.nav.home")}
          </Link>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              onClick={() => setLang(lang === "zh" ? "en" : "zh")}
            >
              <Globe className="h-3.5 w-3.5" />
              {lang === "zh" ? "中文" : "EN"}
            </Button>
            <ThemeSwitcher compact />
          </div>
        </div>
        <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
          <LoginCard
            title={lang === "en" ? "Admin Login" : "Admin 登录"}
            description={
              lang === "en"
                ? "You need to log in first to access the admin panel."
                : "后台页面需要先完成登录。登录成功后会继续停留在当前管理路径。"
            }
            redirectTo={window.location.pathname + window.location.search}
          />
        </div>
      </div>
    );
  }

  const sidebarHiddenOnMobile = !isDesktop && !sidebarOpen;
  const effectiveCollapsed = isDesktop && collapsed;

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="wm-backdrop-grid absolute inset-0 opacity-60" />
      </div>

      {/* Mobile overlay */}
      {!isDesktop && sidebarOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      {/* Persistent collapsible desktop sidebar + slide-over mobile drawer */}
      <aside
        ref={sidebarRef}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-all duration-200",
          isDesktop
            ? effectiveCollapsed
              ? "w-[68px] translate-x-0"
              : "w-[244px] translate-x-0"
            : cn("w-[256px] shadow-2xl", sidebarOpen ? "translate-x-0" : "-translate-x-full"),
        )}
        aria-hidden={sidebarHiddenOnMobile}
        inert={sidebarHiddenOnMobile}
      >
        {/* Sidebar brand header */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-sidebar-border px-3",
            effectiveCollapsed ? "justify-center" : "justify-between",
          )}
        >
          <button
            type="button"
            onClick={() => navigateFromSidebar("/")}
            className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t("adminLayout.goHome")}
            title={sitename}
          >
            <BrandMark size="sm" />
            {!effectiveCollapsed ? (
              <div className="min-w-0 text-left">
                <div className="truncate text-sm font-semibold tracking-tight text-foreground">{sitename}</div>
                <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                  <Settings className="h-2.5 w-2.5" />
                  <span>Console</span>
                </div>
              </div>
            ) : null}
          </button>

          {!isDesktop ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setSidebarOpen(false)}
              aria-label={t("adminLayout.closeSidebar")}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          <div className="grid gap-4">
            {navGroups.map((group) => (
              <div key={group.id}>
                {!effectiveCollapsed ? (
                  <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                    {t(group.labelKey)}
                  </div>
                ) : (
                  <div className="mx-2 mb-1.5 h-px bg-sidebar-border" aria-hidden="true" />
                )}
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = isActive(item);
                    const Icon = item.icon;
                    const label = t(item.labelKey);
                    return (
                      <li key={item.to}>
                        <button
                          type="button"
                          onClick={() => navigateFromSidebar(item.to)}
                          aria-current={active ? "page" : undefined}
                          title={effectiveCollapsed ? label : undefined}
                          className={cn(
                            "group relative flex w-full items-center gap-2.5 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            effectiveCollapsed ? "justify-center px-0 py-2" : "px-2.5 py-1.5",
                            active
                              ? "bg-primary/12 text-primary"
                              : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                          )}
                        >
                          {active ? (
                            <span
                              className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary"
                              aria-hidden="true"
                            />
                          ) : null}
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0 transition-colors",
                              active ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
                            )}
                          />
                          {!effectiveCollapsed ? (
                            <span className="truncate text-left text-[13px]">{label}</span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        {/* Sidebar Footer */}
        <div className="shrink-0 border-t border-sidebar-border p-2">
          <Link
            to="/"
            onClick={() => setSidebarOpen(false)}
            title={effectiveCollapsed ? t("admin.nav.home") : undefined}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg text-[13px] font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground",
              effectiveCollapsed ? "justify-center px-0 py-2" : "px-2.5 py-1.5",
            )}
          >
            <Home className="h-4 w-4 shrink-0" />
            {!effectiveCollapsed ? <span className="truncate">{t("admin.nav.home")}</span> : null}
          </Link>
          <button
            type="button"
            disabled={logoutPending}
            title={effectiveCollapsed ? t("admin.nav.logout") : undefined}
            onClick={() => void handleLogout()}
            className={cn(
              "mt-0.5 flex w-full items-center gap-2.5 rounded-lg text-[13px] font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50",
              effectiveCollapsed ? "justify-center px-0 py-2" : "px-2.5 py-1.5",
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!effectiveCollapsed ? <span className="truncate">{t("admin.nav.logout")}</span> : null}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div
        className={cn(
          "min-h-screen transition-[padding-left] duration-200",
          isDesktop ? (effectiveCollapsed ? "pl-[68px]" : "pl-[244px]") : "pl-0",
        )}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-xl">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              {!isDesktop ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  ref={menuButtonRef}
                  onClick={() => setSidebarOpen(true)}
                  aria-label={t("adminLayout.openSidebar")}
                  aria-expanded={sidebarOpen}
                >
                  <Menu className="h-4.5 w-4.5" aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  onClick={() => setCollapsed((prev) => !prev)}
                  aria-label={effectiveCollapsed ? t("adminLayout.expandSidebar") : t("adminLayout.collapseSidebar")}
                  title={effectiveCollapsed ? t("adminLayout.expandSidebar") : t("adminLayout.collapseSidebar")}
                >
                  {effectiveCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
              )}

              <div className="flex min-w-0 items-center gap-2 text-sm">
                <span className="hidden text-xs font-semibold uppercase tracking-[0.16em] text-primary sm:inline">
                  {breadcrumb.main}
                </span>
                {breadcrumb.sub ? (
                  <>
                    <span className="hidden text-muted-foreground/50 sm:inline">/</span>
                    <span className="truncate font-semibold text-foreground">{breadcrumb.sub}</span>
                  </>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              <Button
                variant="outline"
                size="xs"
                className="h-8 gap-1.5"
                onClick={() => navigate("/")}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("admin.nav.home")}</span>
              </Button>
              <Button
                variant="outline"
                size="xs"
                className="h-8 gap-1.5"
                onClick={() => setLang(lang === "zh" ? "en" : "zh")}
              >
                <Globe className="h-3.5 w-3.5" />
                {lang === "zh" ? "中文" : "EN"}
              </Button>
              <ThemeSwitcher compact />
            </div>
          </div>

          {subNavChildren.length > 0 ? (
            <div className="border-t border-border/60 px-3 py-2 sm:px-6">
              <div className="overflow-x-auto">
                <div className="flex min-w-max gap-1.5">
                  {subNavChildren.map((child) => {
                    const active = location.pathname === child.to;
                    return (
                      <Button
                        key={child.to}
                        variant={active ? "secondary" : "ghost"}
                        size="xs"
                        className={cn(
                          "h-8 shrink-0 rounded-lg px-3",
                          active && "border border-border bg-card text-foreground shadow-xs",
                        )}
                        aria-current={active ? "page" : undefined}
                        onClick={() => navigate(child.to)}
                      >
                        {t(child.labelKey)}
                      </Button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </header>

        {/* Page Content */}
        <main className="mx-auto max-w-[1440px] px-3 py-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:px-6 sm:py-6">
          {logoutError ? <AlertBanner variant="error" className="mb-4">{logoutError}</AlertBanner> : null}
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
        </main>
      </div>
    </div>
  );
}
