import { useEffect } from "react";
import { useAppState } from "../providers/AppStateProvider";
import { AppProviders } from "../providers/AppProviders";
import { AppRouter } from "../router/AppRouter";
import { AppErrorBoundary } from "@/shared/ui/AppErrorBoundary";

function useCleanupTempKey() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tempKey = params.get("temp_key");

    if (!tempKey) return;

    params.delete("temp_key");
    const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
    window.history.replaceState({}, document.title, next);
  }, []);
}

function BootstrapEffects() {
  const { publicInfo } = useAppState();

  useEffect(() => {
    document.title = typeof publicInfo?.sitename === "string" && publicInfo.sitename.trim() ? publicInfo.sitename : "wait-web-next";
  }, [publicInfo]);

  return null;
}

export function AppBootstrap() {
  useCleanupTempKey();

  return (
    <AppProviders>
      <BootstrapEffects />
      <AppErrorBoundary>
        <AppRouter />
      </AppErrorBoundary>
    </AppProviders>
  );
}
