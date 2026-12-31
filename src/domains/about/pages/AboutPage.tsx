import { useEffect, useState } from "react";
import { LayoutDashboard, Package2, RefreshCw, ShieldCheck } from "lucide-react";

import { useAppState } from "@/app/providers/AppStateProvider";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { StatCard, StatCardSmall } from "@/shared/ui/StatCard";
import {
  checkSystemUpdate,
  fetchSystemUpdateStatus,
  fetchVersion,
  startSystemUpdateUpgrade,
  type SystemUpdateCheck,
  type SystemUpdateStatus,
  type VersionPayload,
} from "../api";

function normalizeVersionValue(raw: string) {
  return raw.trim().replace(/^v/i, "");
}

export function AboutPage() {
  const { t } = useLang();
  const { publicInfo } = useAppState();
  const [version, setVersion] = useState<VersionPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [updateStatus, setUpdateStatus] = useState<SystemUpdateStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<SystemUpdateCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [upgradePhase, setUpgradePhase] = useState<"idle" | "starting" | "waiting">("idle");
  const [upgradeBaseline, setUpgradeBaseline] = useState("");
  const [upgradeTarget, setUpgradeTarget] = useState("");
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  const [upgradeNotice, setUpgradeNotice] = useState<string | null>(null);

  const copy = {
    loadingTitle: t("about.loading.title"),
    loadingDesc: t("about.loading.desc"),
    loadError: t("about.loadError"),
    headerLabel: t("about.header.label"),
    headerTitle: t("about.header.title"),
    headerDesc: t("about.header.desc"),
    siteName: t("about.siteName"),
    version: t("about.version"),
    buildHash: t("about.buildHash"),
    siteOverviewLabel: t("about.siteOverview.label"),
    siteOverviewTitle: t("about.siteOverview.title"),
    siteOverviewDesc: t("about.siteOverview.desc"),
    desc: t("about.desc"),
    theme: t("about.theme"),
    privateSite: t("about.privateSite"),
    oauth: t("about.oauth"),
    recordPreserve: t("about.recordPreserve"),
    pingRecordPreserve: t("about.pingRecordPreserve"),
    enabled: t("about.enabled"),
    disabled: t("about.disabled"),
    hours: t("about.hours"),
    ossLabel: t("about.oss.label"),
    ossTitle: t("about.oss.title"),
    ossDesc: t("about.oss.desc"),
    mitGroup: t("about.group.mit"),
    goGroup: t("about.group.go"),
    updateLabel: t("about.update.label"),
    updateTitle: t("about.update.title"),
    updateDesc: t("about.update.desc"),
    updateCurrentVersion: t("about.update.currentVersion"),
    updateLatestVersion: t("about.update.latestVersion"),
    updateNotChecked: t("about.update.notChecked"),
    updateCheck: t("about.update.check"),
    updateChecking: t("about.update.checking"),
    updateUpgradeNow: t("about.update.upgradeNow"),
    updateUpgrading: t("about.update.upgrading"),
    updateUpToDate: t("about.update.upToDate"),
    updateAvailable: (latest: string) => t("about.update.newVersionAvailable", { version: latest }),
    updateCheckFailed: t("about.update.checkFailed"),
    updateStatusFailed: t("about.update.statusFailed"),
    updateConfirmTitle: t("about.update.confirmTitle"),
    updateConfirmDesc: (latest: string) => t("about.update.confirmDesc", { version: latest }),
    updateConfirmSubmit: t("about.update.confirmSubmit"),
    updateCancel: t("about.update.cancel"),
    updateUnsupported: t("about.update.unsupported"),
    updateFailed: t("about.update.upgradeFailed"),
    updateRestarting: t("about.update.restarting"),
    updateSuccess: (latest: string) => t("about.update.success", { version: latest }),
    updateNotApplied: t("about.update.notApplied"),
    updateTimeout: t("about.update.timeout"),
  };

  const licenseGroups = [
    {
      name: copy.mitGroup,
      // review-2026-11-30: removed unused xterm dependency; review-2026-12-10: removed unused next-themes
      items: ["React", "React Router", "Vite", "TypeScript", "lucide-react"],
    },
    {
      name: copy.goGroup,
      items: ["gin-gonic/gin", "gorm", "gorilla/websocket", "spf13/cobra", "pquerna/otp"],
    },
  ];

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    void fetchVersion(controller.signal)
      .then((payload) => {
        if (!cancelled) {
          setVersion(payload);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : copy.loadError);
        }
      });

    void fetchSystemUpdateStatus(controller.signal)
      .then((payload) => {
        if (cancelled) return;
        setUpdateStatus(payload);
        setStatusError(null);
        if (payload.upgrade_in_progress) {
          setUpgradeBaseline(payload.current_version);
          setUpgradeTarget(payload.upgrade_target_version || "");
          setUpgradePhase("waiting");
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setStatusError(cause instanceof Error ? cause.message : copy.updateStatusFailed);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [copy.loadError, copy.updateStatusFailed]);

  useEffect(() => {
    if (upgradePhase !== "waiting") {
      return;
    }
    let cancelled = false;
    let attempts = 0;
    let timer: number | undefined;

    const poll = async () => {
      attempts += 1;
      try {
        const next = await fetchSystemUpdateStatus();
        if (cancelled) return;
        setUpdateStatus(next);
        setStatusError(null);
        const current = normalizeVersionValue(next.current_version);
        const baseline = normalizeVersionValue(upgradeBaseline);
        const target = normalizeVersionValue(upgradeTarget);
        const changed = baseline ? current !== baseline : target ? current === target : false;
        if (!next.upgrade_in_progress) {
          setUpgradePhase("idle");
          if (changed) {
            setUpgradeNotice(t("about.update.success", { version: next.current_version }));
            setUpgradeError(null);
            setCheckResult({
              current_version: next.current_version,
              latest_version: `v${current}`,
              has_update: false,
            });
            void fetchVersion()
              .then((payload) => {
                if (!cancelled) setVersion(payload);
              })
              .catch(() => undefined);
          } else {
            setUpgradeError(t("about.update.notApplied"));
          }
          return;
        }
      } catch {
        // 服务重启期间连接失败是预期行为，继续轮询直到新版本上线或超时。
      }
      if (cancelled) return;
      if (attempts >= 45) {
        setUpgradePhase("idle");
        setUpgradeError(t("about.update.timeout"));
        return;
      }
      timer = window.setTimeout(() => {
        void poll();
      }, 2000);
    };

    timer = window.setTimeout(() => {
      void poll();
    }, 1500);
    return () => {
      cancelled = true;
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [upgradePhase, upgradeBaseline, upgradeTarget, t]);

  const upgrading = upgradePhase !== "idle";
  const canUpgrade = Boolean(checkResult?.has_update) && Boolean(updateStatus?.upgrade_supported) && !upgrading;

  async function handleCheckUpdate() {
    setChecking(true);
    setCheckError(null);
    setUpgradeNotice(null);
    setUpgradeError(null);
    try {
      const result = await checkSystemUpdate();
      setCheckResult(result);
      try {
        const status = await fetchSystemUpdateStatus();
        setUpdateStatus(status);
        setStatusError(null);
      } catch {
        // 版本检查结果仍可展示；状态刷新失败不覆盖检查结果。
      }
    } catch (cause) {
      setCheckError(cause instanceof Error ? cause.message : copy.updateCheckFailed);
    } finally {
      setChecking(false);
    }
  }

  function openUpgradeConfirm() {
    if (!canUpgrade) return;
    setCheckError(null);
    setUpgradeError(null);
    setUpgradeNotice(null);
    setConfirmOpen(true);
  }

  async function handleConfirmUpgrade() {
    const target = checkResult?.latest_version || "";
    if (!target || upgrading) return;
    setConfirmOpen(false);
    setUpgradeError(null);
    setUpgradeNotice(null);
    setUpgradeBaseline(updateStatus?.current_version || version?.version || "");
    setUpgradeTarget(target);
    setUpgradePhase("starting");
    try {
      await startSystemUpdateUpgrade(target);
      setUpgradePhase("waiting");
    } catch (cause) {
      setUpgradePhase("idle");
      setUpgradeError(cause instanceof Error ? cause.message : copy.updateFailed);
    }
  }

  if (!version && !error) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.headerLabel}</div>
          <CardTitle className="mt-2 text-3xl">{copy.headerTitle}</CardTitle>
          <CardDescription className="mt-2">{copy.headerDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label={copy.siteName} valueClassName="text-lg">{publicInfo?.sitename || "wait"}</StatCard>
          <StatCard label={copy.version} valueClassName="text-lg">{version?.version || "unknown"}</StatCard>
          <StatCard label={copy.buildHash} valueClassName="font-mono text-sm" className="sm:col-span-2 lg:col-span-1">{version?.hash || "unknown"}</StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <RefreshCw className="h-4 w-4" />
            {copy.updateLabel}
          </div>
          <CardTitle className="text-xl">{copy.updateTitle}</CardTitle>
          <CardDescription>{copy.updateDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCardSmall
              label={copy.updateCurrentVersion}
              value={updateStatus?.current_version || version?.version || "unknown"}
            />
            <StatCardSmall
              label={copy.updateLatestVersion}
              value={checkResult?.latest_version || copy.updateNotChecked}
            />
          </div>

          {statusError ? <AlertBanner variant="error">{statusError}</AlertBanner> : null}
          {updateStatus && !updateStatus.upgrade_supported && !upgrading ? (
            <AlertBanner variant="warning">
              {updateStatus.unsupported_reason || copy.updateUnsupported}
            </AlertBanner>
          ) : null}
          {checkError ? <AlertBanner variant="error">{checkError}</AlertBanner> : null}
          {upgradeError ? <AlertBanner variant="error">{upgradeError}</AlertBanner> : null}
          {upgradeNotice ? <AlertBanner variant="success">{upgradeNotice}</AlertBanner> : null}
          {checkResult && !checkResult.has_update && !upgrading && !checkError ? (
            <AlertBanner variant="success">{copy.updateUpToDate}</AlertBanner>
          ) : null}
          {checkResult?.has_update && !upgrading && !checkError ? (
            <AlertBanner variant="info">{copy.updateAvailable(checkResult.latest_version)}</AlertBanner>
          ) : null}
          {upgradePhase === "starting" ? (
            <AlertBanner variant="info">{copy.updateUpgrading}</AlertBanner>
          ) : null}
          {upgradePhase === "waiting" ? (
            <AlertBanner variant="info">{copy.updateRestarting}</AlertBanner>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleCheckUpdate()}
              disabled={checking || upgrading}
            >
              <RefreshCw className={checking ? "animate-spin" : undefined} />
              {checking ? copy.updateChecking : copy.updateCheck}
            </Button>
            <Button type="button" onClick={openUpgradeConfirm} disabled={!canUpgrade}>
              {upgrading ? copy.updateUpgrading : copy.updateUpgradeNow}
            </Button>
          </div>
        </CardContent>
      </Card>

      {confirmOpen ? (
        <ResponsiveDialog
          open
          onClose={() => setConfirmOpen(false)}
          aria-labelledby="about-upgrade-confirm-title"
          className="sm:max-w-lg"
        >
          <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle id="about-upgrade-confirm-title" className="text-xl">{copy.updateConfirmTitle}</CardTitle>
              <CardDescription className="mt-2">
                {copy.updateConfirmDesc(checkResult?.latest_version || "")}
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className="w-full sm:w-auto"
              onClick={() => setConfirmOpen(false)}
            >
              {copy.updateCancel}
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2 sm:flex sm:justify-end">
              <Button variant="outline" type="button" onClick={() => setConfirmOpen(false)}>
                {copy.updateCancel}
              </Button>
              <Button type="button" onClick={() => void handleConfirmUpgrade()}>
                {copy.updateConfirmSubmit}
              </Button>
            </div>
          </CardContent>
        </ResponsiveDialog>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <LayoutDashboard className="h-4 w-4" />
              {copy.siteOverviewLabel}
            </div>
            <CardTitle className="text-xl">{copy.siteOverviewTitle}</CardTitle>
            <CardDescription>{copy.siteOverviewDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {[
              { label: copy.desc, value: typeof publicInfo?.description === "string" && publicInfo.description.trim() ? publicInfo.description : "—" },
              { label: copy.theme, value: typeof publicInfo?.theme === "string" && publicInfo.theme.trim() ? publicInfo.theme : "default" },
              { label: copy.privateSite, value: publicInfo?.private_site ? copy.enabled : copy.disabled },
              { label: copy.oauth, value: publicInfo?.oauth_enable ? publicInfo.oauth_provider || copy.enabled : copy.disabled },
              { label: copy.recordPreserve, value: typeof publicInfo?.record_preserve_time === "number" ? `${publicInfo.record_preserve_time} ${copy.hours}` : "—" },
              { label: copy.pingRecordPreserve, value: typeof publicInfo?.ping_record_preserve_time === "number" ? `${publicInfo.ping_record_preserve_time} ${copy.hours}` : "—" },
            ].map((item) => (
              <StatCardSmall key={item.label} label={item.label} value={item.value} />
            ))}
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Package2 className="h-4 w-4" />
              {copy.ossLabel}
            </div>
            <CardTitle className="text-xl">{copy.ossTitle}</CardTitle>
            <CardDescription>{copy.ossDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {licenseGroups.map((group) => (
              <div key={group.name} className="rounded-2xl border border-border/60 bg-background/70 p-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  <strong className="text-sm text-foreground">{group.name}</strong>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {group.items.map((item) => (
                    <Badge key={item} variant="outline">{item}</Badge>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
