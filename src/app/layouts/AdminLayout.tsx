import { Activity, Bell, FolderCog, LayoutDashboard, LogOut, Logs, MonitorSmartphone, PackageOpen, Settings, UserCircle2, Waves, ChevronRight, Home, Menu, X, Globe, ArrowLeft, Moon, Sun, Radar, ShieldAlert } from "lucide-react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { useAppState } from "@/app/providers/AppStateProvider";
import { LoginCard } from "@/shared/ui/LoginCard";
import { RouteErrorBoundary } from "@/shared/ui/RouteErrorBoundary";
import { Button } from "@/shared/ui/Button";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { cn } from "@/shared/utils/cn";
import { useEffect, useState, useRef } from "react";
import { useLang } from "@/shared/i18n/LangProvider";
import { useTheme } from "next-themes";
import { deferEffectTask } from "@/shared/utils/deferredEffect";

const navItems = [
  { to: "/admin", labelKey: "admin.nav.servers", icon: MonitorSmartphone },
  { to: "/admin/sessions", labelKey: "admin.nav.sessions", icon: Waves },
  { to: "/admin/account", labelKey: "admin.nav.account", icon: UserCircle2 },
  { to: "/admin/ping", labelKey: "admin.nav.latency", icon: Activity },
  { to: "/admin/monitoring", labelKey: "admin.nav.monitoring", icon: Radar },
  { to: "/admin/incidents", labelKey: "admin.nav.incidents", icon: ShieldAlert },
  // review-2026-11-30 P2-22: expose orphaned /admin/notification/* routes in admin navigation.
  {
    to: "/admin/notification",
    labelKey: "admin.nav.notifications",
    icon: Bell,
    expandable: true,
    children: [
      { to: "/admin/settings/notification", labelKey: "admin.nav.notifications.settings" },
      { to: "/admin/notification/offline", labelKey: "admin.nav.notifications.offline" },
      { to: "/admin/notification/load", labelKey: "admin.nav.notifications.load" },
      { to: "/admin/notification/channels", labelKey: "admin.nav.notifications.channels" },
    ],
  },
  { to: "/admin/subscription", labelKey: "admin.nav.subscription", icon: PackageOpen },
  {
    to: "/admin/settings",
    labelKey: "admin.nav.settings",
    icon: Settings,
    expandable: true,
    children: [
      { to: "/admin/settings/site", labelKey: "admin.nav.settings.site" },
      { to: "/admin/settings/theme", labelKey: "admin.nav.settings.theme" },
      { to: "/admin/settings/sign-on", labelKey: "admin.nav.settings.login" },
      { to: "/admin/settings/notification", labelKey: "admin.nav.settings.notification" },
      { to: "/admin/settings/general", labelKey: "admin.nav.settings.general" },
    ],
  },
  { to: "/admin/logs", labelKey: "admin.nav.logs", icon: Logs },
  { to: "/admin/theme_managed", labelKey: "admin.nav.theme", icon: FolderCog },
  { to: "/admin/about", labelKey: "admin.nav.about", icon: LayoutDashboard },
];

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
  const { resolvedTheme, setTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [logoutPending, setLogoutPending] = useState(false);
  const sitename = typeof publicInfo?.sitename === "string" && publicInfo.sitename.trim() ? publicInfo.sitename : "wait";
  const isDark = resolvedTheme === "dark";
  const ThemeIcon = isDark ? Sun : Moon;
  const themeLabel = isDark ? t("adminLayout.themeDark") : t("adminLayout.themeLight");

  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => deferEffectTask(() => setSidebarOpen(false)), [location.pathname]);

  // 侧边栏收起前，如果焦点还停在它内部，先交给顶栏的菜单按钮。
  //
  // 不这么做的话，子树变成 inert 的瞬间焦点持有者失效，浏览器会把焦点重置到
  // document 顶部 —— 键盘用户每次点击导航都要从头 Tab 一遍。
  // review-2026-07-26 复审
  useEffect(() => {
    if (sidebarOpen) {
      return;
    }
    const active = document.activeElement as HTMLElement | null;
    if (active && sidebarRef.current?.contains(active)) {
      menuButtonRef.current?.focus();
    }
  }, [sidebarOpen]);

  const toggleExpand = (id: string) => {
    setExpandedMenus((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const navigateFromSidebar = (to: string) => {
    setSidebarOpen(false);
    navigate(to);
  };

  const isActive = (path: string) => {
    if (path === "/admin") return location.pathname === path;
    return location.pathname.startsWith(path);
  };

  const breadcrumb = getBreadcrumb(location.pathname, t);
  const settingsChildren = navItems.find((item) => item.to === "/admin/settings" && item.expandable)?.children ?? [];
  const notificationChildren = navItems.find((item) => item.to === "/admin/notification" && item.expandable)?.children ?? [];
  const isSettingsRoute = location.pathname.startsWith("/admin/settings");
  const isNotificationRoute = location.pathname.startsWith("/admin/notification");
  const subNavChildren = isNotificationRoute ? notificationChildren : isSettingsRoute ? settingsChildren : [];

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
      <div className="mx-auto max-w-2xl px-6 py-10">
        <LoginCard
          title={lang === "en" ? "Admin Login" : "Admin 登录"}
          description={lang === "en" ? "You need to log in first to access the admin panel." : "后台页面需要先完成登录。登录成功后会继续停留在当前管理路径。"}
          redirectTo={window.location.pathname + window.location.search}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      {/*
        侧边栏用 translate-x 移出视口，但 transform 不会把元素移出可访问性树 ——
        关闭状态下它仍然可被 Tab 聚焦，键盘用户会"消失"进一段看不见的导航里。
        用 inert 把整棵子树移出交互与 Tab 序列（浏览器不支持 inert 时，
        aria-hidden 至少让屏幕阅读器跳过）。review-2026-07-26 P2
      */}
      <aside
        ref={sidebarRef}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-border/40 bg-card shadow-xl transition-transform duration-300",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
        aria-hidden={!sidebarOpen}
        inert={!sidebarOpen}
      >
        {/* Logo */}
        <div className="flex h-14 items-center justify-between border-b border-border/40 px-4">
          <button
            onClick={() => navigateFromSidebar("/")}
            className="flex items-center gap-2"
            aria-label={t("adminLayout.goHome")}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary">
              <Activity className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-base font-bold text-primary">{sitename}</span>
          </button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => setSidebarOpen(false)}
            aria-label={t("adminLayout.closeSidebar")}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-2">
          <ul className="space-y-0.5">
            {navItems.map((item) => {
              const active = isActive(item.to);
              const expanded = expandedMenus.includes(item.to);
              const Icon = item.icon;

              return (
                <li key={item.to}>
                  <button
                    onClick={() => {
                      if (item.expandable) {
                        toggleExpand(item.to);
                      } else {
                        navigateFromSidebar(item.to);
                      }
                    }}
                    aria-current={active && !item.expandable ? "page" : undefined}
                    aria-expanded={item.expandable ? expanded : undefined}
                    className={cn(
                      "group flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all",
                      active && !item.expandable
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4.5 w-4.5 flex-shrink-0",
                        active && !item.expandable
                          ? "text-primary"
                          : "text-muted-foreground group-hover:text-foreground"
                      )}
                    />
                    <span className="flex-1 text-left">{t(item.labelKey)}</span>
                    {item.expandable && (
                      <ChevronRight
                        className={cn(
                          "h-3.5 w-3.5 text-muted-foreground transition-transform",
                          expanded && "rotate-90"
                        )}
                      />
                    )}
                  </button>

                  {/* Sub-menu */}
                  {item.expandable && item.children && expanded && (
                    <ul className="ml-4 mt-0.5 space-y-0.5 border-l border-border pl-2">
                      {item.children.map((child) => {
                        const childActive = location.pathname === child.to;
                        return (
                          <li key={child.to}>
                            <button
                              onClick={() => navigateFromSidebar(child.to)}
                              aria-current={childActive ? "page" : undefined}
                              className={cn(
                                "flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-all",
                                childActive
                                  ? "bg-primary/10 text-primary font-medium"
                                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
                              )}
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-current opacity-40" />
                              {t(child.labelKey)}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Footer */}
        <div className="border-t border-border/40 p-3">
          <Link
            to="/"
            onClick={() => setSidebarOpen(false)}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground transition-all"
          >
            <Home className="h-4.5 w-4.5" />
            {t("admin.nav.home")}
          </Link>
          <Button
            variant="ghost"
            className="mt-1 w-full justify-start gap-2.5 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-destructive"
            disabled={logoutPending}
            onClick={() => void handleLogout()}
          >
            <LogOut className="h-4.5 w-4.5" />
            {t("admin.nav.logout")}
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div>
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-border/40 bg-background/80 backdrop-blur-xl">
          <div className="flex min-h-14 flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-0">
            <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              ref={menuButtonRef}
              onClick={() => setSidebarOpen(true)}
              aria-label={t("adminLayout.openSidebar")}
              aria-expanded={sidebarOpen}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">{breadcrumb.main}</div>
              {breadcrumb.sub ? <div className="truncate text-sm text-foreground">{breadcrumb.sub}</div> : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {/* Back to Home */}
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 px-2 text-xs"
              onClick={() => navigate("/")}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t("admin.nav.home")}
            </Button>
            {/* Language Toggle */}
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 px-2 text-xs"
              onClick={() => setLang(lang === "zh" ? "en" : "zh")}
            >
              <Globe className="h-3.5 w-3.5" />
              {lang === "zh" ? "中文" : "EN"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 px-2 text-xs"
              onClick={() => setTheme(isDark ? "light" : "dark")}
            >
              <ThemeIcon className="h-3.5 w-3.5" />
              {themeLabel}
            </Button>
          </div>
          </div>
          {subNavChildren.length > 0 ? (
            <div className="border-t border-border/40 px-3 py-3 sm:px-6">
              <div className="overflow-x-auto">
                <div className="flex min-w-max gap-2">
                  {subNavChildren.map((child) => {
                    const active = location.pathname === child.to;
                    return (
                      <Button
                        key={child.to}
                        variant={active ? "secondary" : "ghost"}
                        size="sm"
                        className="h-9 shrink-0 rounded-full px-4"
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
        <main className="px-3 py-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:px-6 sm:py-6">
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
