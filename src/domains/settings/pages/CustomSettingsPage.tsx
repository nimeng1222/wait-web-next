import { useEffect, useState } from "react";
import { Braces, FileCode2 } from "lucide-react";

import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { useSiteSettings } from "../hooks/useSiteSettings";
import type { SiteSettings } from "../types";

const MAX_CUSTOM_INJECTION_LENGTH = 16_384;

function Field({ label, inputId, children, help }: { label: string; inputId: string; children: React.ReactNode; help?: string }) {
  return (
    <div className="grid gap-2 text-sm">
      <label htmlFor={inputId} className="font-medium text-muted-foreground">{label}</label>
      {children}
      {help ? <span className="text-sm text-muted-foreground">{help}</span> : null}
    </div>
  );
}

export function CustomSettingsPage() {
  const { lang } = useLang();
  const copy = lang === "zh"
    ? {
        title: "自定义设置",
        sectionTitle: "自定义设置",
        description: "管理自定义 Head/Body 注入与基础脚本地址配置。",
        configured: "已配置",
        notConfigured: "未配置",
        loadingTitle: "正在加载自定义设置",
        loadingDescription: "正在读取自定义 Head/Body 与脚本地址配置。",
        saveFallback: "保存自定义设置失败",
        saved: "自定义设置已保存",
        saving: "保存中...",
        scriptsBadge: "脚本",
        scriptsTitle: "基础脚本地址",
        scriptsDescription: "用于覆盖主题静态脚本基地址。为空时使用默认站点地址。",
        saveScripts: "保存脚本地址",
        injectionBadge: "注入",
        injectionTitle: "自定义注入",
        injectionDescription: "保存到 `custom_head` 与 `custom_body`，但会拒绝脚本标签、事件属性、javascript: URL 与外链资源。",
        saveInjection: "保存自定义注入",
        fieldHead: "自定义 Head",
        fieldBody: "自定义 Body",
      }
    : {
        title: "Custom Settings",
        sectionTitle: "Custom Settings",
        description: "Manage custom Head/Body injection and base scripts URL configuration.",
        configured: "Configured",
        notConfigured: "Not configured",
        loadingTitle: "Loading Custom Settings",
        loadingDescription: "Reading custom Head/Body and scripts URL configuration.",
        saveFallback: "Failed to save custom settings",
        saved: "Custom settings saved",
        saving: "Saving...",
        scriptsBadge: "Scripts",
        scriptsTitle: "Base Scripts URL",
        scriptsDescription: "Override the theme static script base URL. Leave empty to use the default site address.",
        saveScripts: "Save Scripts URL",
        injectionBadge: "Injection",
        injectionTitle: "Custom Injection",
        injectionDescription: "Save `custom_head` and `custom_body`, but reject script tags, event attributes, javascript: URLs, and external resources.",
        saveInjection: "Save Custom Injection",
        fieldHead: "Custom Head",
        fieldBody: "Custom Body",
      };
  const { settings, loading, error, saving, save } = useSiteSettings();
  const [customHead, setCustomHead] = useState("");
  const [customBody, setCustomBody] = useState("");
  const [baseScriptsUrl, setBaseScriptsUrl] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);
  const baseScriptsFieldId = "custom-settings-base-scripts";
  const customHeadFieldId = "custom-settings-custom-head";
  const customBodyFieldId = "custom-settings-custom-body";

  useEffect(() => {
    setCustomHead(settings.custom_head || "");
    setCustomBody(settings.custom_body || "");
    setBaseScriptsUrl(settings.base_scripts_url || "");
  }, [settings]);

  async function handleSave(input: Partial<SiteSettings>) {
    setSubmitError(null);
    setActionState(null);

    try {
      await save(input);
      setActionState(copy.saved);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.saveFallback);
    }
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDescription} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.title}</div>
          <CardTitle className="mt-2 text-3xl">{copy.sectionTitle}</CardTitle>
          <CardDescription className="mt-2">{copy.description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.scriptsBadge}</div>
            <div className="mt-2"><Badge variant={customHead.trim() ? "default" : "outline"}>{customHead.trim() ? copy.configured : copy.notConfigured}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.injectionBadge}</div>
            <div className="mt-2"><Badge variant={customBody.trim() ? "default" : "outline"}>{customBody.trim() ? copy.configured : copy.notConfigured}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.scriptsBadge}</div>
            <div className="mt-2"><Badge variant={baseScriptsUrl.trim() ? "default" : "outline"}>{baseScriptsUrl.trim() ? copy.configured : copy.notConfigured}</Badge></div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}
      {actionState ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{actionState}</div> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Braces className="h-4 w-4" />
              {copy.scriptsBadge}
            </div>
            <CardTitle className="text-xl">{copy.scriptsTitle}</CardTitle>
            <CardDescription>{copy.scriptsDescription}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label={copy.scriptsBadge} inputId={baseScriptsFieldId}>
              <input
                id={baseScriptsFieldId}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={baseScriptsUrl}
                onChange={(event) => setBaseScriptsUrl(event.target.value)}
                placeholder={window.location.origin}
              />
            </Field>
            <div className="grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={saving} onClick={() => void handleSave({ base_scripts_url: baseScriptsUrl })}>
                {saving ? copy.saving : copy.saveScripts}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <FileCode2 className="h-4 w-4" />
              {copy.injectionBadge}
            </div>
            <CardTitle className="text-xl">{copy.injectionTitle}</CardTitle>
            <CardDescription>{copy.injectionDescription}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label={copy.fieldHead} inputId={customHeadFieldId}>
              <textarea id={customHeadFieldId} maxLength={MAX_CUSTOM_INJECTION_LENGTH} className="min-h-36 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={customHead} onChange={(event) => setCustomHead(event.target.value)} />
            </Field>
            <Field label={copy.fieldBody} inputId={customBodyFieldId}>
              <textarea id={customBodyFieldId} maxLength={MAX_CUSTOM_INJECTION_LENGTH} className="min-h-36 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={customBody} onChange={(event) => setCustomBody(event.target.value)} />
            </Field>
            <div className="grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={saving} onClick={() => void handleSave({ custom_head: customHead, custom_body: customBody })}>
                {saving ? copy.saving : copy.saveInjection}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
