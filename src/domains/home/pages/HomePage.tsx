import { useMemo, useState } from "react";
import { Search, Activity } from "lucide-react";
import { useRpc } from "@/app/providers/RpcProvider";
import { LoadingView } from "@/shared/ui/LoadingView";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLocalStorageState } from "@/shared/utils/storage";
import { HomeControls, type ViewMode } from "../components/HomeControls";
import { HomeNodeGrid } from "../components/HomeNodeGrid";
import { HomeNodeTable } from "../components/HomeNodeTable";
import { HomeStatusPanel } from "../components/HomeStatusPanel";
import { useHomeNodes } from "../hooks/useHomeNodes";
import { RenewalAlerts } from "@/domains/subscriptions/components/RenewalAlerts";
import { useLang } from "@/shared/i18n/LangProvider";
import { useIsMobile } from "@/shared/utils/useMediaQuery";

function DashboardHero({ connectionState, liveReady, lang }: { connectionState: string; liveReady: boolean; lang: "zh" | "en" }) {
  const copy = lang === "zh"
    ? { title: "系统概览", ready: "就绪", pending: "等待" }
    : { title: "System overview", ready: "ready", pending: "pending" };

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/70 px-3 py-2 shadow-sm backdrop-blur">
      <div className="flex items-center gap-2">
        <Activity className="h-3.5 w-3.5 text-primary" />
        <span className="text-xs font-semibold tracking-tight">{copy.title}</span>
      </div>
      <div className="flex items-center gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 font-medium text-blue-600 dark:text-blue-400">
          RPC2 · {connectionState}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">
          {liveReady ? copy.ready : copy.pending}
        </span>
      </div>
    </section>
  );
}

function EmptyNodesState({ lang }: { lang: "zh" | "en" }) {
  const copy = lang === "zh"
    ? { title: "未找到匹配的节点", desc: "尝试调整搜索关键词、切换分组，或检查数据源是否已经同步。" }
    : { title: "No matching nodes", desc: "Try another keyword, switch groups, or check whether data has synced." };

  return (
    <Card className="border-border/60 bg-card/80 shadow-sm">
      <CardContent className="flex flex-col items-center justify-center py-20 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
          <Search className="h-6 w-6" />
        </div>
        <CardTitle className="text-xl">{copy.title}</CardTitle>
        <CardDescription className="mt-2">{copy.desc}</CardDescription>
      </CardContent>
    </Card>
  );
}

function HomePageSectionWrapper({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3">{children}</div>;
}

export function HomePage() {
  const { lang } = useLang();
  const isMobile = useIsMobile();
  const { connectionState, connectionError } = useRpc();
  const { nodes, liveData, loading, error, liveReady, stats } = useHomeNodes();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGroup, setSelectedGroup] = useLocalStorageState<string>("home:selected-group", "all");
  const [viewMode, setViewMode] = useLocalStorageState<ViewMode>("home:view-mode", "grid");
  const effectiveViewMode: ViewMode = isMobile ? "grid" : viewMode;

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

  if (loading) {
    return <LoadingView title={lang === "zh" ? "正在加载首页节点数据" : "Loading home nodes"} description={lang === "zh" ? "正在通过 RPC2 读取节点基础信息和实时状态。" : "Fetching node metadata and realtime status via RPC2."} />;
  }

  if (error && nodes.length === 0) {
    return (
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <CardTitle className="text-3xl">{lang === "zh" ? "首页" : "Home"}</CardTitle>
          <CardDescription>{lang === "zh" ? "首页节点数据加载失败。" : "Failed to load home node data."}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <HomePageSectionWrapper>
      <DashboardHero connectionState={connectionState} liveReady={liveReady} lang={lang} />

      {connectionError ? (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {connectionError}
        </div>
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

      <RenewalAlerts nodes={nodes} />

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
      />

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}

      {filteredNodes.length === 0 ? (
        <EmptyNodesState lang={lang} />
      ) : effectiveViewMode === "grid" ? (
        <HomeNodeGrid nodes={filteredNodes} liveData={liveData} />
      ) : (
        <HomeNodeTable nodes={filteredNodes} liveData={liveData} />
      )}
    </HomePageSectionWrapper>
  );
}
