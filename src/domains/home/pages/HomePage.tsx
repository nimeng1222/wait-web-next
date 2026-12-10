import { Suspense, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useRpc } from "@/app/providers/RpcProvider";
import { RPC2ConnectionState } from "@/shared/utils/rpc2";
import { useAppState } from "@/app/providers/AppStateProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { LoadingView } from "@/shared/ui/LoadingView";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLocalStorageState } from "@/shared/utils/storage";
import { HomeControls, type ViewMode } from "../components/HomeControls";
import { HomeNodeGrid } from "../components/HomeNodeGrid";
import { HomeStatusPanel } from "../components/HomeStatusPanel";
import { useHomeNodes } from "../hooks/useHomeNodes";
import { useLang } from "@/shared/i18n/LangProvider";
import { useIsMobile } from "@/shared/utils/useMediaQuery";
import { HomeIncidentSummary } from "../components/HomeIncidentSummary";
import { lazyPage } from "@/app/router/lazyPage";
import { deferEffectTask } from "@/shared/utils/deferredEffect";

const HomeNodeTable = lazyPage(() => import("../components/HomeNodeTable"), "HomeNodeTable");
const RenewalAlerts = lazyPage(() => import("@/domains/subscriptions/components/RenewalAlerts"), "RenewalAlerts");

function EmptyNodesState({ t }: { t: (key: string, params?: Record<string, string>) => string }) {
  const copy = {
    title: t("home.empty.title"),
    desc: t("home.empty.desc"),
  };

  return (
    <Card className="border-border/80 bg-card">
      <CardContent className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-secondary text-muted-foreground">
          <Search className="h-5 w-5" />
        </div>
        <CardTitle className="text-lg">{copy.title}</CardTitle>
        <CardDescription className="mt-1.5">{copy.desc}</CardDescription>
      </CardContent>
    </Card>
  );
}

export function HomePage() {
  const { t } = useLang();
  const { publicInfo, session } = useAppState();
  const isMobile = useIsMobile();
  const { connectionState, connectionError } = useRpc();
  const { nodes, liveData, loading, error, liveReady, liveFresh, stats } = useHomeNodes();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGroup, setSelectedGroup] = useLocalStorageState<string>("home:selected-group", "all");
  const [viewMode, setViewMode] = useLocalStorageState<ViewMode>("home:view-mode", "grid");
  const [showRenewalAlerts, setShowRenewalAlerts] = useState(false);
  const effectiveViewMode: ViewMode = isMobile ? "grid" : viewMode;
  const hasPricedNodes = useMemo(
    () => nodes.some((node) => Number.isFinite(node.price) && node.price > 0),
    [nodes],
  );
  const shouldLoadRenewalAlerts = session.logged_in || hasPricedNodes;

  useEffect(() => {
    if (!shouldLoadRenewalAlerts) {
      return undefined;
    }
    return deferEffectTask(() => {
      let idleId: number | undefined;
      let timer: number | undefined;
      let active = true;
      const show = () => {
        void RenewalAlerts.preload().then(() => {
          if (active) setShowRenewalAlerts(true);
        }).catch(() => undefined);
      };

      if ("requestIdleCallback" in window) {
        idleId = window.requestIdleCallback(show, { timeout: 1_500 });
      } else {
        timer = globalThis.setTimeout(show, 500);
      }
      return () => {
        active = false;
        if (idleId !== undefined) window.cancelIdleCallback(idleId);
        if (timer !== undefined) globalThis.clearTimeout(timer);
      };
    });
  }, [shouldLoadRenewalAlerts]);

  const groups = useMemo(() => {
    const set = new Set(nodes.map((node) => node.group).filter((group) => group.trim()));
    return Array.from(set).sort();
  }, [nodes]);

  const filteredNodes = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const onlineSet = new Set(liveData.online);
    const searchByOnlineState = term === "online" || term === "在线" || term === "offline" || term === "离线";

    return nodes.filter((node) => {
      if (selectedGroup !== "all" && node.group !== selectedGroup) {
        return false;
      }

      if (!term) {
        return true;
      }

      const online = onlineSet.has(node.uuid);

      return (
        node.name.toLowerCase().includes(term) ||
        node.region.toLowerCase().includes(term) ||
        node.os.toLowerCase().includes(term) ||
        node.arch.toLowerCase().includes(term) ||
        node.public_remark.toLowerCase().includes(term) ||
        (!Number.isNaN(Number(term)) && String(node.price).includes(term)) ||
        (searchByOnlineState && ((term === "online" || term === "在线") ? online : !online))
      );
    });
  }, [liveData.online, nodes, searchTerm, selectedGroup]);

  const filteredOnlineCount = useMemo(() => {
    const onlineSet = new Set(liveData.online);
    return filteredNodes.filter((node) => onlineSet.has(node.uuid)).length;
  }, [filteredNodes, liveData.online]);

  const nodeNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const node of nodes) {
      map[node.uuid] = node.name;
    }
    return map;
  }, [nodes]);

  if (loading) {
    return <LoadingView title={t("home.loading.title")} description={t("home.loading.desc")} />;
  }

  if (error && nodes.length === 0) {
    return (
      <Card className="border-border/80 bg-card">
        <CardHeader>
          <CardTitle className="text-2xl">{t("home.error.title")}</CardTitle>
          <CardDescription>{t("home.error.desc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <AlertBanner variant="error">{error}</AlertBanner>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-3.5">
      <HomeIncidentSummary nodeNames={nodeNames} />

      {connectionError ? (
        <AlertBanner variant="error">{connectionError}</AlertBanner>
      ) : null}

      {/* review-2026-11-30 P2-22: gate stale warning on online nodes or non-CONNECTED WS
          so idle clusters with 0 online nodes do not show a false-positive stale banner. */}
      {liveReady && !liveFresh && (stats.online > 0 || connectionState !== RPC2ConnectionState.CONNECTED) ? (
        <AlertBanner variant="warning">{t("home.stale.desc")}</AlertBanner>
      ) : null}

      <HomeStatusPanel
        online={stats.online}
        total={stats.total}
        onlineRegions={stats.onlineRegions}
        totalUp={stats.totalUp}
        totalDown={stats.totalDown}
        speedUp={stats.speedUp}
        speedDown={stats.speedDown}
      />

      {shouldLoadRenewalAlerts && showRenewalAlerts ? (
        <Suspense fallback={null}>
          <RenewalAlerts nodes={nodes} />
        </Suspense>
      ) : null}

      <HomeControls
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        selectedGroup={selectedGroup}
        onSelectedGroupChange={setSelectedGroup}
        groups={groups}
        viewMode={effectiveViewMode}
        onViewModeChange={setViewMode}
        filteredCount={filteredNodes.length}
        totalCount={selectedGroup === "all" ? nodes.length : nodes.filter((node) => node.group === selectedGroup).length}
        onlineCount={filteredOnlineCount}
        tableSupported={!isMobile}
        onTableIntent={() => void HomeNodeTable.preload().catch(() => undefined)}
      />

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}

      {filteredNodes.length === 0 ? (
        <EmptyNodesState t={t} />
      ) : effectiveViewMode === "grid" ? (
        <HomeNodeGrid
          nodes={filteredNodes}
          liveData={liveData}
          allowExternalRates={publicInfo?.allow_external_exchange_rates === true}
        />
      ) : (
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl border border-border bg-card/60" aria-busy="true" />}>
          <HomeNodeTable nodes={filteredNodes} liveData={liveData} />
        </Suspense>
      )}
    </div>
  );
}
