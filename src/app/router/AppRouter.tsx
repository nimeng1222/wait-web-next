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
  const { isBootstrapping } = useAppState();
  const { lang } = useLang();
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

  if (isBootstrapping || !initialRouteReady) {
    return <LoadingView />;
  }

  return (
    <Suspense
      fallback={(
        <LoadingView
          title={lang === "zh" ? "正在加载页面" : "Loading Page"}
          description={lang === "zh" ? "正在按需加载当前页面资源。" : "Loading route resources on demand."}
        />
      )}
    >
      {routing}
    </Suspense>
  );
}
