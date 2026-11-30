import { useEffect, useState } from "react";
import { Braces, FileCode2 } from "lucide-react";

import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { LoadingView } from "@/shared/ui/LoadingView";
import { StatCard } from "@/shared/ui/StatCard";
import { useSiteSettings } from "../hooks/useSiteSettings";
import type { SiteSettings } from "../types";
import { deferEffectTask } from "@/shared/utils/deferredEffect";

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
  const { t } = useLang();
  const copy = {
    title: t("customSettings.title"),
    sectionTitle: t("customSettings.sectionTitle"),
    description: t("customSettings.description"),
    configured: t("customSettings.configured"),
    notConfigured: t("customSettings.notConfigured"),
    loadingTitle: t("customSettings.loadingTitle"),
    loadingDescription: t("customSettings.loadingDescription"),
    saveFallback: t("customSettings.saveFallback"),
    saved: t("customSettings.saved"),
    saving: t("customSettings.saving"),
    scriptsBadge: t("customSettings.scriptsBadge"),
    scriptsTitle: t("customSettings.scriptsTitle"),
    scriptsDescription: t("customSettings.scriptsDescription"),
    saveScripts: t("customSettings.saveScripts"),
    injectionBadge: t("customSettings.injectionBadge"),
    injectionTitle: t("customSettings.injectionTitle"),
    injectionDescription: t("customSettings.injectionDescription"),
    saveInjection: t("customSettings.saveInjection"),
    fieldHead: t("customSettings.fieldHead"),
    fieldBody: t("customSettings.fieldBody"),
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
    return deferEffectTask(() => {
      setCustomHead(settings.custom_head || "");
      setCustomBody(settings.custom_body || "");
      setBaseScriptsUrl(settings.base_scripts_url || "");
    });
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
          {/* review-2026-11-30 P3: match StatCard labels to Custom Head, Custom Body, and Base Scripts URL */}
          <StatCard label={copy.fieldHead}>
            <Badge variant={customHead.trim() ? "default" : "outline"}>{customHead.trim() ? copy.configured : copy.notConfigured}</Badge>
          </StatCard>
          <StatCard label={copy.fieldBody}>
            <Badge variant={customBody.trim() ? "default" : "outline"}>{customBody.trim() ? copy.configured : copy.notConfigured}</Badge>
          </StatCard>
          <StatCard label={copy.scriptsBadge} className="sm:col-span-2 lg:col-span-1">
            <Badge variant={baseScriptsUrl.trim() ? "default" : "outline"}>{baseScriptsUrl.trim() ? copy.configured : copy.notConfigured}</Badge>
          </StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {submitError ? <AlertBanner variant="error">{submitError}</AlertBanner> : null}
      {actionState ? <AlertBanner variant="success">{actionState}</AlertBanner> : null}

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
