import { useMemo, useState } from "react";
import { Clock3, ShieldCheck, Trash2 } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { useAppState } from "@/app/providers/AppStateProvider";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { useLang } from "@/shared/i18n/LangProvider";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { useSessions } from "../hooks/useSessions";
import type { SessionRecord } from "../types";

type SessionDetailProps = {
  session: SessionRecord;
  current: string;
  copy: { [key: string]: string };
};

function formatSessionAge(dateText: string, lang: string) {
  const diff = Date.now() - new Date(dateText).getTime();
  const seconds = Math.floor(Math.max(diff, 0) / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (lang === "zh") {
    if (seconds < 60) return "刚刚";
    if (days > 0) return `${days} 天前`;
    if (hours > 0) return `${hours} 小时前`;
    return `${minutes} 分钟前`;
  }
  if (seconds < 60) return "just now";
  if (days > 0) return `${days} day${days > 1 ? "s" : ""} ago`;
  if (hours > 0) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  return `${minutes} minute${minutes > 1 ? "s" : ""} ago`;
}

function describeUserAgent(value: string) {
  const text = value.toLowerCase();
  if (!text) return "Unknown";
  if (text.includes("windows")) return "Windows";
  if (text.includes("mac os") || text.includes("macintosh")) return "macOS";
  if (text.includes("iphone") || text.includes("ipad")) return "iOS";
  if (text.includes("android")) return "Android";
  if (text.includes("linux")) return "Linux";
  return value.length > 48 ? `${value.slice(0, 48)}...` : value;
}

function formatSessionId(value: string) {
  if (!value) return "—";
  if (value.length <= 18) return value;
  return `${value.slice(0, 12)}...${value.slice(-6)}`;
}

function SessionDetail({ session, current, copy }: SessionDetailProps) {
  const isCurrent = session.session === current;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {[
        { label: copy.statusLabel, value: isCurrent ? copy.currentSession : copy.otherSession },
        { label: "Session", value: formatSessionId(session.session) },
        { label: copy.loginMethodLabel, value: session.login_method || copy.dash },
        { label: copy.createdAtLabel, value: new Date(session.created_at).toLocaleString() },
        { label: copy.expiresAtLabel, value: new Date(session.expires).toLocaleString() },
        { label: copy.latestOnlineLabel, value: `${new Date(session.latest_online).toLocaleString()} (${formatSessionAge(session.latest_online, copy._lang)})` },
        { label: copy.loginIpLabel, value: session.ip || copy.dash },
        { label: copy.latestIpLabel, value: session.latest_ip || copy.dash },
        { label: copy.userAgentLabel, value: session.user_agent || copy.dash },
        { label: copy.latestUserAgentLabel, value: session.latest_user_agent || copy.dash },
      ].map((item) => (
        <div key={item.label} className="rounded-2xl border border-border/60 bg-background/70 p-4">
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{item.label}</div>
          <div className="mt-2 break-all text-sm font-semibold text-foreground">{item.value}</div>
        </div>
      ))}
    </div>
  );
}

export function SessionsPage() {
  const { lang } = useLang();
  const copy = lang === "zh"
    ? {
        statusLabel: "状态",
        currentSession: "当前会话",
        otherSession: "其他会话",
        loginMethodLabel: "登录方式",
        createdAtLabel: "创建时间",
        expiresAtLabel: "过期时间",
        latestOnlineLabel: "最近在线",
        loginIpLabel: "登录 IP",
        latestIpLabel: "最近 IP",
        userAgentLabel: "User Agent",
        latestUserAgentLabel: "最近 User Agent",
        dropConfirm: (id: string) => `确定删除会话 ${id} 吗？`,
        dropAllConfirm: "确定删除全部会话吗？当前登录也会失效。",
        dropError: "删除会话失败",
        dropAllError: "删除全部会话失败",
        loadingTitle: "正在加载会话管理",
        loadingDesc: "正在读取后台会话列表与当前登录信息。",
        headerEyebrow: "Sessions",
        headerTitle: "会话管理",
        headerDesc: "查看活动会话、识别当前登录，并支持单个删除或全部下线。",
        dropAllBtn: "全部下线",
        statTotal: "会话总数",
        statCurrent: "当前会话",
        statDetail: "当前详情面板",
        noSessions: "暂无会话",
        listTitle: "活动会话",
        listDesc: "点击行可在右侧查看完整来源与时间信息。",
        thSession: "Session",
        thDevice: "设备",
        thLoginIp: "登录 IP",
        thLatestIp: "最近 IP",
        thLatestOnline: "最近在线",
        thExpires: "过期时间",
        thActions: "操作",
        badgeCurrent: "当前",
        badgeOther: "其他",
        deleteBtn: "删除",
        emptySessions: "暂无活动会话",
        detailEyebrow: "Session Detail",
        detailTitle: "会话详情",
        detailDesc: "显示当前选中会话的来源、生命周期和最近活动轨迹。",
        emptyDetail: "暂无详情",
        dash: "—",
        _lang: "zh",
      }
    : {
        statusLabel: "Status",
        currentSession: "Current Session",
        otherSession: "Other Session",
        loginMethodLabel: "Login Method",
        createdAtLabel: "Created At",
        expiresAtLabel: "Expires At",
        latestOnlineLabel: "Latest Online",
        loginIpLabel: "Login IP",
        latestIpLabel: "Latest IP",
        userAgentLabel: "User Agent",
        latestUserAgentLabel: "Latest User Agent",
        dropConfirm: (id: string) => `Are you sure you want to delete session ${id}?`,
        dropAllConfirm: "Are you sure you want to delete all sessions? Your current login will also be invalidated.",
        dropError: "Failed to delete session",
        dropAllError: "Failed to delete all sessions",
        loadingTitle: "Loading Session Management",
        loadingDesc: "Reading backend session list and current login information.",
        headerEyebrow: "Sessions",
        headerTitle: "Session Management",
        headerDesc: "View active sessions, identify current login, and support individual deletion or logout all.",
        dropAllBtn: "Logout All",
        statTotal: "Total Sessions",
        statCurrent: "Current Session",
        statDetail: "Detail Panel",
        noSessions: "No sessions",
        listTitle: "Active Sessions",
        listDesc: "Click a row to view full source and time information on the right.",
        thSession: "Session",
        thDevice: "Device",
        thLoginIp: "Login IP",
        thLatestIp: "Latest IP",
        thLatestOnline: "Latest Online",
        thExpires: "Expires At",
        thActions: "Actions",
        badgeCurrent: "Current",
        badgeOther: "Other",
        deleteBtn: "Delete",
        emptySessions: "No active sessions",
        detailEyebrow: "Session Detail",
        detailTitle: "Session Detail",
        detailDesc: "Shows the source, lifecycle, and recent activity of the selected session.",
        emptyDetail: "No details",
        dash: "—",
        _lang: "en",
      };
  const { logout } = useAppState();
  const { sessions, loading, error, busy, dropSession, dropAllSessions } = useSessions();
  const [selected, setSelected] = useState<SessionRecord | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectedSession = useMemo(() => selected ?? sessions.data[0] ?? null, [selected, sessions.data]);

  async function handleDropSession(session: SessionRecord) {
    if (!window.confirm(copy.dropConfirm(formatSessionId(session.session)))) {
      return;
    }

    setSubmitError(null);

    try {
      await dropSession(session.session);
      if (session.session === sessions.current) {
        await logout();
        window.location.href = "/";
        return;
      }
      if (selected?.session === session.session) {
        setSelected(null);
      }
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.dropError);
    }
  }

  async function handleDropAll() {
    if (!window.confirm(copy.dropAllConfirm)) {
      return;
    }

    setSubmitError(null);

    try {
      await dropAllSessions();
      await logout();
      window.location.href = "/";
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.dropAllError);
    }
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{copy.headerEyebrow}</div>
            <CardTitle className="mt-2 text-3xl">{copy.headerTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.headerDesc}</CardDescription>
          </div>
          <Button variant="destructive" className="w-full sm:w-auto" onClick={() => void handleDropAll()} disabled={busy || sessions.data.length === 0}>
            <Trash2 className="h-4 w-4" />
            {copy.dropAllBtn}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.statTotal}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{sessions.data.length}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.statCurrent}</div>
            <div className="mt-2 font-mono text-sm font-semibold text-foreground">{sessions.current ? formatSessionId(sessions.current) : copy.dash}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.statDetail}</div>
            <div className="mt-2 text-sm font-semibold text-foreground">{selectedSession ? describeUserAgent(selectedSession.latest_user_agent || selectedSession.user_agent || "") : copy.noSessions}</div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.listTitle}</CardTitle>
            <CardDescription>{copy.listDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveDataView
              breakpoint="md"
              mobile={(
                <div className="grid gap-3">
                  {sessions.data.map((session) => {
                    const isCurrent = session.session === sessions.current;
                    const isActive = selectedSession?.session === session.session;
                    return (
                      <div
                        key={session.session}
                        role="button"
                        tabIndex={0}
                        className={isActive ? "rounded-2xl border border-primary/40 bg-primary/5 px-4 py-4 text-left" : "rounded-2xl border border-border/60 bg-background/70 px-4 py-4 text-left transition-colors hover:bg-secondary/20"}
                        onClick={() => setSelected(session)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelected(session);
                          }
                        }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-foreground">{formatSessionId(session.session)}</span>
                              <Badge variant={isCurrent ? "default" : "outline"}>{isCurrent ? copy.badgeCurrent : session.login_method || copy.badgeOther}</Badge>
                            </div>
                            <div className="mt-2 text-sm text-muted-foreground">{describeUserAgent(session.user_agent)}</div>
                          </div>
                          <div className="text-right text-xs text-muted-foreground">{formatSessionAge(session.latest_online, lang)}</div>
                        </div>
                        <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
                          <span>{copy.loginIpLabel}: {session.ip || copy.dash}</span>
                          <span>{copy.latestIpLabel}: {session.latest_ip || copy.dash}</span>
                          <span>{copy.expiresAtLabel}: {new Date(session.expires).toLocaleString()}</span>
                        </div>
                        <div className="mt-4">
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            disabled={busy}
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleDropSession(session);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                            {copy.deleteBtn}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  {sessions.data.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">
                      {copy.emptySessions}
                    </div>
                  ) : null}
                </div>
              )}
              desktop={(
                <div className="overflow-x-auto rounded-2xl border border-border/60">
                  <table className="min-w-[880px] w-full border-collapse text-sm">
                    <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">{copy.thSession}</th>
                        <th className="px-4 py-3">{copy.thDevice}</th>
                        <th className="px-4 py-3">{copy.thLoginIp}</th>
                        <th className="px-4 py-3">{copy.thLatestIp}</th>
                        <th className="px-4 py-3">{copy.thLatestOnline}</th>
                        <th className="px-4 py-3">{copy.thExpires}</th>
                        <th className="px-4 py-3">{copy.thActions}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions.data.map((session) => {
                        const isCurrent = session.session === sessions.current;
                        const isActive = selectedSession?.session === session.session;

                        return (
                          <tr
                            key={session.session}
                            className={isActive ? "cursor-pointer border-t border-border/40 bg-primary/5" : "cursor-pointer border-t border-border/40 transition-colors hover:bg-secondary/20"}
                            onClick={() => setSelected(session)}
                          >
                            <td className="px-4 py-3">
                              <div className="grid gap-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-semibold text-foreground">{formatSessionId(session.session)}</span>
                                  <Badge variant={isCurrent ? "default" : "outline"}>{isCurrent ? copy.badgeCurrent : session.login_method || copy.badgeOther}</Badge>
                                </div>
                                <span className="text-xs text-muted-foreground">{formatSessionId(session.session)}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3">{describeUserAgent(session.user_agent)}</td>
                            <td className="px-4 py-3">{session.ip || copy.dash}</td>
                            <td className="px-4 py-3">{session.latest_ip || copy.dash}</td>
                            <td className="px-4 py-3">{formatSessionAge(session.latest_online, lang)}</td>
                            <td className="px-4 py-3">{new Date(session.expires).toLocaleString()}</td>
                            <td className="px-4 py-3">
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={busy}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void handleDropSession(session);
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                                {copy.deleteBtn}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                      {sessions.data.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-12 text-center text-sm text-muted-foreground">
                            {copy.emptySessions}
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              )}
            />
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <ShieldCheck className="h-4 w-4" />
              {copy.detailEyebrow}
            </div>
            <CardTitle className="text-xl">{copy.detailTitle}</CardTitle>
            <CardDescription>{copy.detailDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {selectedSession ? (
              <>
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.latestOnlineLabel}</div>
                    <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                      <Clock3 className="h-4 w-4 text-primary" />
                      {formatSessionAge(selectedSession.latest_online, lang)}
                    </div>
                  </div>
                  <Badge variant={selectedSession.session === sessions.current ? "default" : "secondary"}>
                    {selectedSession.session === sessions.current ? copy.currentSession : copy.otherSession}
                  </Badge>
                </div>
                <SessionDetail session={selectedSession} current={sessions.current} copy={copy as unknown as { [key: string]: string }} />
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{copy.emptyDetail}</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
