import type { RouteObject } from "react-router";
import { Navigate } from "react-router";
import { PublicLayout } from "../layouts/PublicLayout";
import { HomePage } from "@/domains/home/pages/HomePage";
import { lazyPage, type PreloadableLazyComponent } from "./lazyPage";
import { AuthenticatedRoute } from "./AuthenticatedRoute";

const AdminLayout = lazyPage(() => import("../layouts/AdminLayout"), "AdminLayout");
const NodeDetailPage = lazyPage(() => import("@/domains/node-detail/pages/NodeDetailPage"), "NodeDetailPage");
const AdminClientsPage = lazyPage(() => import("@/domains/admin-clients/pages/AdminClientsPage"), "AdminClientsPage");
const SubscriptionAdminPage = lazyPage(() => import("@/domains/subscriptions/pages/SubscriptionAdminPage"), "SubscriptionAdminPage");
const SiteSettingsPage = lazyPage(() => import("@/domains/settings/pages/SiteSettingsPage"), "SiteSettingsPage");
const GeneralSettingsPage = lazyPage(() => import("@/domains/settings/pages/GeneralSettingsPage"), "GeneralSettingsPage");
const SignOnSettingsPage = lazyPage(() => import("@/domains/settings/pages/SignOnSettingsPage"), "SignOnSettingsPage");
const NotificationSettingsPage = lazyPage(() => import("@/domains/settings/pages/NotificationSettingsPage"), "NotificationSettingsPage");
const ThemeSettingsPage = lazyPage(() => import("@/domains/settings/pages/ThemeSettingsPage"), "ThemeSettingsPage");
const CustomSettingsPage = lazyPage(() => import("@/domains/settings/pages/CustomSettingsPage"), "CustomSettingsPage");
const SessionsPage = lazyPage(() => import("@/domains/sessions/pages/SessionsPage"), "SessionsPage");
const LogsPage = lazyPage(() => import("@/domains/logs/pages/LogsPage"), "LogsPage");
const AccountPage = lazyPage(() => import("@/domains/account/pages/AccountPage"), "AccountPage");
const PingTasksPage = lazyPage(() => import("@/domains/ping-tasks/pages/PingTasksPage"), "PingTasksPage");
const MonitoringPage = lazyPage(() => import("@/domains/monitoring/pages/MonitoringPage"), "MonitoringPage");
const IncidentsPage = lazyPage(() => import("@/domains/monitoring/pages/IncidentsPage"), "IncidentsPage");
const AboutPage = lazyPage(() => import("@/domains/about/pages/AboutPage"), "AboutPage");
const NotificationGeneralPage = lazyPage(() => import("@/domains/notifications/pages/NotificationGeneralPage"), "NotificationGeneralPage");
const NotificationOfflinePage = lazyPage(() => import("@/domains/notifications/pages/NotificationOfflinePage"), "NotificationOfflinePage");
const NotificationLoadPage = lazyPage(() => import("@/domains/notifications/pages/NotificationLoadPage"), "NotificationLoadPage");
const NotificationChannelsPage = lazyPage(() => import("@/domains/notifications/pages/NotificationChannelsPage"), "NotificationChannelsPage");
const ThemeManagedPage = lazyPage(() => import("@/domains/theme-managed/pages/ThemeManagedPage"), "ThemeManagedPage");
const AdminExecPage = lazyPage(() => import("@/domains/exec/pages/AdminExecPage"), "AdminExecPage");
const TerminalPage = lazyPage(() => import("@/domains/terminal/pages/TerminalPage"), "TerminalPage");
const ManageCompatibilityPage = lazyPage(() => import("@/domains/compatibility/pages/ManageCompatibilityPage"), "ManageCompatibilityPage");
const NotFoundPage = lazyPage(() => import("@/domains/common/pages/NotFoundPage"), "NotFoundPage");

function lazyRoute(Component: PreloadableLazyComponent) {
  return {
    element: <Component />,
    handle: {
      preload: Component.preload,
    },
  } satisfies Pick<RouteObject, "element" | "handle">;
}

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "instance/:uuid", ...lazyRoute(NodeDetailPage) },
    ],
  },
  {
    path: "/admin",
    ...lazyRoute(AdminLayout),
    children: [
      { index: true, ...lazyRoute(AdminClientsPage) },
      { path: "subscription", ...lazyRoute(SubscriptionAdminPage) },
      { path: "theme_managed", ...lazyRoute(ThemeManagedPage) },
      { path: "sessions", ...lazyRoute(SessionsPage) },
      { path: "account", ...lazyRoute(AccountPage) },
      {
        path: "settings",
        children: [
          { index: true, element: <Navigate to="site" replace /> },
          { path: "site", ...lazyRoute(SiteSettingsPage) },
          { path: "theme", ...lazyRoute(ThemeSettingsPage) },
          { path: "custom", ...lazyRoute(CustomSettingsPage) },
          { path: "sign-on", ...lazyRoute(SignOnSettingsPage) },
          { path: "notification", ...lazyRoute(NotificationSettingsPage) },
          { path: "general", ...lazyRoute(GeneralSettingsPage) },
        ],
      },
      { path: "notification/offline", ...lazyRoute(NotificationOfflinePage) },
      { path: "notification/load", ...lazyRoute(NotificationLoadPage) },
      { path: "notification/channels", ...lazyRoute(NotificationChannelsPage) },
      { path: "notification/general", ...lazyRoute(NotificationGeneralPage) },
      { path: "ping", ...lazyRoute(PingTasksPage) },
      { path: "monitoring", ...lazyRoute(MonitoringPage) },
      { path: "incidents", ...lazyRoute(IncidentsPage) },
      { path: "about", ...lazyRoute(AboutPage) },
      { path: "logs", ...lazyRoute(LogsPage) },
      { path: "exec", ...lazyRoute(AdminExecPage) },
    ],
  },
  {
    element: <AuthenticatedRoute />,
    children: [
      { path: "/terminal", ...lazyRoute(TerminalPage) },
    ],
  },
  { path: "/manage/*", ...lazyRoute(ManageCompatibilityPage) },
  { path: "*", ...lazyRoute(NotFoundPage) },
];
