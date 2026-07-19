import { Suspense, useEffect, useState } from "react";
import { matchRoutes, useLocation, useRoutes } from "react-router-dom";
import { useAppState } from "@/app/providers/AppStateProvider";
import { useLang } from "@/shared/i18n/LangProvider";
import { LoadingView } from "@/shared/ui/LoadingView";
import { routes } from "./routes";

type RouteHandle = {
  preload?: () => Promise<unknown>;
};

export function AppRouter() {
  const { isBootstrapping, publicInfo, publicLoading, sessionLoading } = useAppState();
  const { t } = useLang();
  const location = useLocation();
  const [initialRouteReady, setInitialRouteReady] = useState(false);
  const routing = useRoutes(routes);

  useEffect(() => {
    let cancelled = false;
    const matches = matchRoutes(routes, location) ?? [];
    const preloads = matches
      .map((match) => (match.route.handle as RouteHandle | undefined)?.preload)
      .filter((preload): preload is NonNullable<RouteHandle["preload"]> => typeof preload === "function");

    void Promise.allSettled(preloads.map((preload) => preload())).finally(() => {
      if (!cancelled) {
        setInitialRouteReady(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [location]);

  // 公开路由（PublicLayout 下的首页和节点详情）只需 publicInfo 就绪即可开始渲染，
  // 不必等 /api/me；私密站点额外等 /api/me，避免已登录用户闪现登录框。
  // 其余路由（/admin、/terminal 等）维持原门控：等 isBootstrapping（含 /api/me）完成，
  // 由 AdminLayout 的 session 判断兜底鉴权，不提前放出后台内容。
  const isPublicRoute = location.pathname === "/" || location.pathname.startsWith("/instance/");
  const publicRouteReady = !publicLoading && (!publicInfo?.private_site || !sessionLoading);

  if (!initialRouteReady || (isPublicRoute ? !publicRouteReady : isBootstrapping)) {
    return <LoadingView />;
  }

  return (
    <Suspense
      fallback={(
        <LoadingView
          title={t("loading.pageTitle")}
          description={t("loading.pageDesc")}
        />
      )}
    >
      {routing}
    </Suspense>
  );
}
