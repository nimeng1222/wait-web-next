import { useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { debounce } from "@/shared/utils/debounce";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { LoadingView } from "@/shared/ui/LoadingView";
import { StatCard } from "@/shared/ui/StatCard";
import { useSiteSettings } from "@/domains/settings/hooks/useSiteSettings";
import type { SiteSettings } from "@/domains/settings/types";

function ToggleRow({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4" />
    </label>
  );
}

// review-2026-11-30 P2-22: use local string draft state (matching NotificationSettingsPage)
// so clearing or typing multi-digit numbers does not snap back to the server value mid-edit.
function NumberField({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(() => String(value));
  const prevValueRef = useRef(value);

  useEffect(() => {
    if (prevValueRef.current !== value) {
      prevValueRef.current = value;
      return deferEffectTask(() => setDraft(String(value)));
    }
    return undefined;
  }, [value]);

  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      <input
        className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          const trimmed = raw.trim();
          if (!trimmed) {
            return;
          }
          const next = Number(trimmed);
          if (
            Number.isFinite(next) &&
            (min === undefined || next >= min) &&
            (max === undefined || next <= max)
          ) {
            onChange(next);
          }
        }}
      />
    </label>
  );
}

export function NotificationGeneralPage() {
  const { t } = useLang();
  const copy = {
    saveFallback: t("notificationGeneral.saveFallback"),
    loadingTitle: t("notificationGeneral.loading.title"),
    loadingDesc: t("notificationGeneral.loading.desc"),
    subtitle: t("notificationGeneral.subtitle"),
    title: t("notificationGeneral.title"),
    description: t("notificationGeneral.description"),
    expireSection: t("notificationGeneral.expireSection"),
    loginSection: t("notificationGeneral.loginSection"),
    trafficSection: t("notificationGeneral.trafficSection"),
    enabled: t("notificationGeneral.enabled"),
    disabled: t("notificationGeneral.disabled"),
    expireCardTitle: t("notificationGeneral.expireCardTitle"),
    expireCardDesc: t("notificationGeneral.expireCardDesc"),
    enableExpire: t("notificationGeneral.enableExpire"),
    leadDaysLabel: t("notificationGeneral.leadDaysLabel"),
    loginCardTitle: t("notificationGeneral.loginCardTitle"),
    loginCardDesc: t("notificationGeneral.loginCardDesc"),
    enableLogin: t("notificationGeneral.enableLogin"),
    trafficThresholdLabel: t("notificationGeneral.trafficThresholdLabel"),
    saving: t("notificationGeneral.saving"),
    idle: t("notificationGeneral.idle"),
  };
  const { settings, loading, error, saving, save } = useSiteSettings();
  const [localError, setLocalError] = useState<string | null>(null);

  // 数字输入防抖（review-P1 #31）：原实现每输入一个字符就 handleSave，
  // 输入 "100" 会触发 3 次 PATCH 请求竞态。debounce 500ms 后用户停止输入才保存。
  // 失败时 setError 而不是 throw（原代码 throw 被 void 吞掉成 unhandled rejection）。
  const debouncedSave = useMemo(
    () =>
      debounce((input: Partial<SiteSettings>, fallback?: string) => {
        void save(input).catch((cause) => {
          setLocalError(cause instanceof ApiError || cause instanceof Error ? cause.message : (fallback ?? copy.saveFallback));
        });
      }, 500),
    [save, copy.saveFallback],
  );

  // review-2026-11-30 P2-22: cancel pending debounced saves on unmount or dependency change.
  useEffect(() => {
    return () => {
      debouncedSave.cancel();
    };
  }, [debouncedSave]);

  async function handleSave(input: Partial<SiteSettings>, fallback?: string) {
    setLocalError(null);
    try {
      await save(input);
    } catch (cause) {
      // 不再 throw（原 throw 被 void 调用吞成 unhandled rejection，review-P1 #31）。
      setLocalError(cause instanceof ApiError || cause instanceof Error ? cause.message : (fallback ?? copy.saveFallback));
    }
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.subtitle}</div>
          <CardTitle className="mt-2 text-3xl">{copy.title}</CardTitle>
          <CardDescription className="mt-2">{copy.description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label={copy.expireSection}>
            <Badge variant={settings.expire_notification_enabled ? "default" : "outline"}>{settings.expire_notification_enabled ? copy.enabled : copy.disabled}</Badge>
          </StatCard>
          <StatCard label={copy.loginSection}>
            <Badge variant={settings.login_notification ? "default" : "outline"}>{settings.login_notification ? copy.enabled : copy.disabled}</Badge>
          </StatCard>
          <StatCard label={copy.trafficSection} className="sm:col-span-2 lg:col-span-1" valueClassName="text-lg">
            {settings.traffic_limit_percentage}%
          </StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {localError ? <AlertBanner variant="error">{localError}</AlertBanner> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.expireCardTitle}</CardTitle>
            <CardDescription>{copy.expireCardDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ToggleRow checked={settings.expire_notification_enabled} label={copy.enableExpire} onChange={(checked) => void handleSave({ expire_notification_enabled: checked })} />
            <NumberField label={copy.leadDaysLabel} value={settings.expire_notification_lead_days} min={0} step="1" onChange={(value) => debouncedSave({ expire_notification_lead_days: Math.trunc(value) })} />
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.loginCardTitle}</CardTitle>
            <CardDescription>{copy.loginCardDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ToggleRow checked={settings.login_notification} label={copy.enableLogin} onChange={(checked) => void handleSave({ login_notification: checked })} />
            <NumberField label={copy.trafficThresholdLabel} value={settings.traffic_limit_percentage} min={0} max={100} step="0.1" onChange={(value) => debouncedSave({ traffic_limit_percentage: value })} />
            <div className="text-sm text-muted-foreground">{saving ? copy.saving : copy.idle}</div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
