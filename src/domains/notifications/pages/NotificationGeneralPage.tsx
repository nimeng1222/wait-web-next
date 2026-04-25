import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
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

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      <input
        className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        type="number"
        value={value}
        onChange={(event) => {
          const next = Number.parseFloat(event.target.value);
          if (!Number.isNaN(next)) {
            onChange(next);
          }
        }}
      />
    </label>
  );
}

export function NotificationGeneralPage() {
  const { lang } = useLang();
  const copy = lang === "zh"
    ? {
        saveFallback: "保存通知通用设置失败",
        loadingTitle: "正在加载通知通用设置",
        loadingDesc: "正在读取到期、登录与流量提醒配置。",
        subtitle: "Notification Rules",
        title: "通知通用设置",
        description: "管理到期提醒、登录提醒和流量阈值配置。",
        expireSection: "到期提醒",
        loginSection: "登录提醒",
        trafficSection: "流量阈值",
        enabled: "已启用",
        disabled: "未启用",
        expireCardTitle: "到期提醒",
        expireCardDesc: "控制续费到期通知和提前通知天数。",
        enableExpire: "启用到期通知",
        leadDaysLabel: "提前通知天数",
        loginCardTitle: "登录与流量提醒",
        loginCardDesc: "控制登录通知和流量超限告警百分比。",
        enableLogin: "启用登录通知",
        trafficThresholdLabel: "流量告警阈值（%）",
        saving: "正在保存配置...",
        idle: "修改后会立即写入后台配置。",
      }
    : {
        saveFallback: "Failed to save general notification settings",
        loadingTitle: "Loading general notification settings",
        loadingDesc: "Reading expiry, login, and traffic alert configurations.",
        subtitle: "Notification Rules",
        title: "General Notification Settings",
        description: "Manage expiry reminders, login notifications, and traffic threshold configurations.",
        expireSection: "Expiry Reminders",
        loginSection: "Login Notifications",
        trafficSection: "Traffic Threshold",
        enabled: "Enabled",
        disabled: "Disabled",
        expireCardTitle: "Expiry Reminders",
        expireCardDesc: "Control renewal expiry notifications and advance notice days.",
        enableExpire: "Enable expiry notifications",
        leadDaysLabel: "Advance notice days",
        loginCardTitle: "Login & Traffic Alerts",
        loginCardDesc: "Control login notifications and traffic limit alert percentage.",
        enableLogin: "Enable login notifications",
        trafficThresholdLabel: "Traffic alert threshold (%)",
        saving: "Saving configuration...",
        idle: "Changes are written to the backend immediately.",
      };
  const { settings, loading, error, saving, save } = useSiteSettings();

  async function handleSave(input: Partial<SiteSettings>, fallback?: string) {
    try {
      await save(input);
    } catch (cause) {
      throw new Error(cause instanceof ApiError || cause instanceof Error ? cause.message : (fallback ?? copy.saveFallback));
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
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.expireSection}</div>
            <div className="mt-2"><Badge variant={settings.expire_notification_enabled ? "default" : "outline"}>{settings.expire_notification_enabled ? copy.enabled : copy.disabled}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.loginSection}</div>
            <div className="mt-2"><Badge variant={settings.login_notification ? "default" : "outline"}>{settings.login_notification ? copy.enabled : copy.disabled}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.trafficSection}</div>
            <div className="mt-2 text-lg font-semibold text-foreground">{settings.traffic_limit_percentage}%</div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.expireCardTitle}</CardTitle>
            <CardDescription>{copy.expireCardDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ToggleRow checked={settings.expire_notification_enabled} label={copy.enableExpire} onChange={(checked) => void handleSave({ expire_notification_enabled: checked })} />
            <NumberField label={copy.leadDaysLabel} value={settings.expire_notification_lead_days} onChange={(value) => void handleSave({ expire_notification_lead_days: value })} />
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.loginCardTitle}</CardTitle>
            <CardDescription>{copy.loginCardDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ToggleRow checked={settings.login_notification} label={copy.enableLogin} onChange={(checked) => void handleSave({ login_notification: checked })} />
            <NumberField label={copy.trafficThresholdLabel} value={settings.traffic_limit_percentage} onChange={(value) => void handleSave({ traffic_limit_percentage: value })} />
            <div className="text-sm text-muted-foreground">{saving ? copy.saving : copy.idle}</div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
