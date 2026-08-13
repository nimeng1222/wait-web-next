import { useMemo, useState } from "react";
import { Clock3, ShieldCheck, Trash2 } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { useAppState } from "@/app/providers/AppStateProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { useLang } from "@/shared/i18n/LangProvider";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { StatCard, StatCardSmall } from "@/shared/ui/StatCard";
import { useSessions } from "../hooks/useSessions";
import type { SessionRecord } from "../types";

type SessionDetailProps = {
  session: SessionRecord;
  current: string;
  copy: { [key: string]: string };
  t: (key: string) => string;
};

function formatSessionAge(dateText: string, t: (key: string) => string) {
  const diff = Date.now() - new Date(dateText).getTime();
  const seconds = Math.floor(Math.max(diff, 0) / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return t("sessions.age.justNow");
  if (days > 0) return (days === 1 ? t("sessions.age.dayAgo") : t("sessions.age.daysAgo").replace("{n}", String(days)));
  if (hours > 0) return (hours === 1 ? t("sessions.age.hourAgo") : t("sessions.age.hoursAgo").replace("{n}", String(hours)));
  return (minutes === 1 ? t("sessions.age.minuteAgo") : t("sessions.age.minutesAgo").replace("{n}", String(minutes)));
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

function SessionDetail({ session, current, copy, t }: SessionDetailProps) {
  const isCurrent = session.session === current;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {[
        { label: copy.statusLabel, value: isCurrent ? copy.currentSession : copy.otherSession },
        { label: "Session", value: formatSessionId(session.session) },
        { label: copy.loginMethodLabel, value: session.login_method || copy.dash },
        { label: copy.createdAtLabel, value: new Date(session.created_at).toLocaleString() },
        { label: copy.expiresAtLabel, value: new Date(session.expires).toLocaleString() },
        { label: copy.latestOnlineLabel, value: `${new Date(session.latest_online).toLocaleString()} (${formatSessionAge(session.latest_online, t)})` },
        { label: copy.loginIpLabel, value: session.ip || copy.dash },
        { label: copy.latestIpLabel, value: session.latest_ip || copy.dash },
        { label: copy.userAgentLabel, value: session.user_agent || copy.dash },
        { label: copy.latestUserAgentLabel, value: session.latest_user_agent || copy.dash },
      ].map((item) => (
        <StatCardSmall key={item.label} label={item.label} value={item.value} />
      ))}
    </div>
  );
}

export function SessionsPage() {
  const { t } = useLang();
    const copy = {
    statusLabel: t("sessions.statusLabel"),
    currentSession: t("sessions.currentSession"),
    otherSession: t("sessions.otherSession"),
    loginMethodLabel: t("sessions.loginMethodLabel"),
    createdAtLabel: t("sessions.createdAtLabel"),
    expiresAtLabel: t("sessions.expiresAtLabel"),
    latestOnlineLabel: t("sessions.latestOnlineLabel"),
    loginIpLabel: t("sessions.loginIpLabel"),
    latestIpLabel: t("sessions.latestIpLabel"),
    userAgentLabel: t("sessions.userAgentLabel"),
    latestUserAgentLabel: t("sessions.latestUserAgentLabel"),
    dropConfirm: (id: string) => t("sessions.dropConfirm").replace("{id}", id),
    dropAllConfirm: t("sessions.dropAllConfirm"),
    dropError: t("sessions.dropError"),
    dropAllError: t("sessions.dropAllError"),
    loadingTitle: t("sessions.loadingTitle"),
    loadingDesc: t("sessions.loadingDesc"),
    headerEyebrow: t("sessions.headerEyebrow"),
    headerTitle: t("sessions.headerTitle"),
    headerDesc: t("sessions.headerDesc"),
    dropAllBtn: t("sessions.dropAllBtn"),
    statTotal: t("sessions.statTotal"),
    statCurrent: t("sessions.statCurrent"),
    statDetail: t("sessions.statDetail"),
    noSessions: t("sessions.noSessions"),
    listTitle: t("sessions.listTitle"),
    listDesc: t("sessions.listDesc"),
    thSession: t("sessions.thSession"),
    thDevice: t("sessions.thDevice"),
    thLoginIp: t("sessions.thLoginIp"),
    thLatestIp: t("sessions.thLatestIp"),
    thLatestOnline: t("sessions.thLatestOnline"),
    thExpires: t("sessions.thExpires"),
    thActions: t("sessions.thActions"),
    badgeCurrent: t("sessions.badgeCurrent"),
    badgeOther: t("sessions.badgeOther"),
    deleteBtn: t("sessions.deleteBtn"),
    emptySessions: t("sessions.emptySessions"),
    detailEyebrow: t("sessions.detailEyebrow"),
    detailTitle: t("sessions.detailTitle"),
    detailDesc: t("sessions.detailDesc"),
    emptyDetail: t("sessions.emptyDetail"),
    dash: t("sessions.dash"),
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
        window.location.assign("/");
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
      window.location.assign("/");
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
          <StatCard label={copy.statTotal}>{sessions.data.length}</StatCard>
          <StatCard label={copy.statCurrent} valueClassName="font-mono text-sm">{sessions.current ? formatSessionId(sessions.current) : copy.dash}</StatCard>
          <StatCard label={copy.statDetail} valueClassName="text-sm" className="sm:col-span-2 lg:col-span-1">{selectedSession ? describeUserAgent(selectedSession.latest_user_agent || selectedSession.user_agent || "") : copy.noSessions}</StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {submitError ? <AlertBanner variant="error">{submitError}</AlertBanner> : null}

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
                          <div className="text-right text-xs text-muted-foreground">{formatSessionAge(session.latest_online, t)}</div>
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
                    <EmptyState>{copy.emptySessions}</EmptyState>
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
                            <td className="px-4 py-3">{formatSessionAge(session.latest_online, t)}</td>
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
                      {formatSessionAge(selectedSession.latest_online, t)}
                    </div>
                  </div>
                  <Badge variant={selectedSession.session === sessions.current ? "default" : "secondary"}>
                    {selectedSession.session === sessions.current ? copy.currentSession : copy.otherSession}
                  </Badge>
                </div>
                <SessionDetail session={selectedSession} current={sessions.current} copy={copy as unknown as { [key: string]: string }} t={t} />
              </>
            ) : (
              <EmptyState>{copy.emptyDetail}</EmptyState>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
