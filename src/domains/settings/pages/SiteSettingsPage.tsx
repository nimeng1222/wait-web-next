import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Globe2, Shield, Sparkles } from "lucide-react";

import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { copyText } from "@/shared/utils/clipboard";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { LoadingView } from "@/shared/ui/LoadingView";
import { StatCard, StatCardSmall } from "@/shared/ui/StatCard";
import { useSiteSettings } from "../hooks/useSiteSettings";
import type { SiteSettings } from "../types";
import { deferEffectTask } from "@/shared/utils/deferredEffect";

const MAX_CUSTOM_INJECTION_LENGTH = 16_384;

function formatExpiry(unixSeconds: number, t: (key: string) => string) {
  if (!unixSeconds) {
    return t("siteSettings.notGenerated");
  }

  return new Date(unixSeconds * 1000).toLocaleString();
}

// eslint-disable-next-line react-refresh/only-export-components
export function buildShareLink(token: string) {
  if (!token) {
    return "";
  }

  return `${window.location.origin}/?temp_key=${encodeURIComponent(token)}`;
}

function Field({ label, inputId, children }: { label: string; inputId: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 text-sm">
      <label htmlFor={inputId} className="font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function ToggleRow({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4" />
    </label>
  );
}

export function SiteSettingsPage() {
  const { t } = useLang();
  const copy = {
    loadingTitle: t("siteSettings.loadingTitle"),
    loadingDesc: t("siteSettings.loadingDesc"),
    pageTitle: t("siteSettings.pageTitle"),
    pageSubtitle: t("siteSettings.pageSubtitle"),
    pageDesc: t("siteSettings.pageDesc"),
    privateSite: t("siteSettings.privateSite"),
    privateOn: t("siteSettings.privateOn"),
    privateOff: t("siteSettings.privateOff"),
    allowCors: t("siteSettings.allowCors"),
    corsOn: t("siteSettings.corsOn"),
    corsOff: t("siteSettings.corsOff"),
    tempShare: t("siteSettings.tempShare"),
    shareGenerated: t("siteSettings.shareGenerated"),
    shareNotGenerated: t("siteSettings.shareNotGenerated"),
    publicInfo: t("siteSettings.publicInfo"),
    publicInfoTitle: t("siteSettings.publicInfoTitle"),
    publicInfoDesc: t("siteSettings.publicInfoDesc"),
    siteName: t("siteSettings.siteName"),
    siteDesc: t("siteSettings.siteDesc"),
    scriptDomain: t("siteSettings.scriptDomain"),
    saveBasic: t("siteSettings.saveBasic"),
    saving: t("siteSettings.saving"),
    accessControl: t("siteSettings.accessControl"),
    accessControlTitle: t("siteSettings.accessControlTitle"),
    accessControlDesc: t("siteSettings.accessControlDesc"),
    enablePrivateSite: t("siteSettings.enablePrivateSite"),
    allowCorsRequest: t("siteSettings.allowCorsRequest"),
    tempShareSection: t("siteSettings.tempShareSection"),
    tempShareTitle: t("siteSettings.tempShareTitle"),
    tempShareDesc: t("siteSettings.tempShareDesc"),
    currentShareLink: t("siteSettings.currentShareLink"),
    expiryTime: t("siteSettings.expiryTime"),
    durationHours: t("siteSettings.durationHours"),
    copyLink: t("siteSettings.copyLink"),
    generateLink: t("siteSettings.generateLink"),
    revokeShare: t("siteSettings.revokeShare"),
    shareOnceHint: t("siteSettings.shareOnceHint"),
    shareHidden: t("siteSettings.shareHidden"),
    customHtml: t("siteSettings.customHtml"),
    customHtmlDesc: t("siteSettings.customHtmlDesc"),
    saveCustomCode: t("siteSettings.saveCustomCode"),
    copiedLink: t("siteSettings.copiedLink"),
    copyFailed: t("siteSettings.copyFailed"),
    saveFailed: t("siteSettings.saveFailed"),
  };
  const { settings, loading, error, saving, save, generateShareToken, revokeShareToken } = useSiteSettings();
  const [sitename, setSitename] = useState("");
  const [description, setDescription] = useState("");
  const [scriptDomain, setScriptDomain] = useState("");
  const [customHead, setCustomHead] = useState("");
  const [customBody, setCustomBody] = useState("");
  const [shareHours, setShareHours] = useState("24");
  // 分享令牌只存哈希、不可回显（review-2026-10-25 D3）：仅保存"本次会话刚生成"
  // 的明文令牌用于展示链接，刷新页面后需重新生成才能再次拿到链接。
  const [generatedShareToken, setGeneratedShareToken] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<string | null>(null);
  // review-2026-11-30 P2-22 / N25: track locally edited fields so post-mutation reloads
  // (e.g. toggling private_site or generating a share token) do not clobber unsaved drafts.
  const dirtyFieldsRef = useRef<Partial<Record<"sitename" | "description" | "script_domain" | "custom_head" | "custom_body", boolean>>>({});

  useEffect(() => {
    if (loading) {
      return undefined;
    }
    return deferEffectTask(() => {
      if (!dirtyFieldsRef.current.sitename) setSitename(settings.sitename || "");
      if (!dirtyFieldsRef.current.description) setDescription(settings.description || "");
      if (!dirtyFieldsRef.current.script_domain) setScriptDomain(settings.script_domain || "");
      if (!dirtyFieldsRef.current.custom_head) setCustomHead(settings.custom_head || "");
      if (!dirtyFieldsRef.current.custom_body) setCustomBody(settings.custom_body || "");
    });
  }, [loading, settings]);

  const shareLink = useMemo(() => buildShareLink(generatedShareToken), [generatedShareToken]);
  const siteNameFieldId = "site-settings-name";
  const siteDescriptionFieldId = "site-settings-description";
  const scriptDomainFieldId = "site-settings-script-domain";
  const shareLinkFieldId = "site-settings-share-link";
  const shareHoursFieldId = "site-settings-share-hours";
  const customHeadFieldId = "site-settings-custom-head";
  const customBodyFieldId = "site-settings-custom-body";

  async function handleAction(action: () => Promise<void>) {
    setSubmitError(null);

    try {
      await action();
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.saveFailed);
    }
  }

  async function handleSave(input: Partial<SiteSettings>) {
    await handleAction(async () => {
      await save(input);
      if ("sitename" in input) dirtyFieldsRef.current.sitename = false;
      if ("description" in input) dirtyFieldsRef.current.description = false;
      if ("script_domain" in input) dirtyFieldsRef.current.script_domain = false;
      if ("custom_head" in input) dirtyFieldsRef.current.custom_head = false;
      if ("custom_body" in input) dirtyFieldsRef.current.custom_body = false;
    });
  }

  async function handleCopyShareLink() {
    if (!shareLink) {
      return;
    }

    try {
      // review-2026-11-30 P2-22 D3: use copyText helper with fallback for non-HTTPS contexts.
      await copyText(shareLink);
      setCopyState(copy.copiedLink);
    } catch {
      setCopyState(copy.copyFailed);
    }
  }

  async function handleGenerateShareLink() {
    const hours = Math.max(1, Number.parseInt(shareHours, 10) || 1);
    setSubmitError(null);
    // review-2026-11-30 P2-22 D3: reset stale copy status on generate.
    setCopyState(null);
    try {
      const created = await generateShareToken(hours * 3600);
      // 明文只在创建响应里出现一次：留在页面状态里供复制，刷新即丢失。
      setGeneratedShareToken(created.tempory_share_token);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.saveFailed);
    }
  }

  async function handleRevokeShareLink() {
    setSubmitError(null);
    // review-2026-11-30 P2-22 D3: reset copy status and only clear generated token after revoke succeeds.
    setCopyState(null);
    try {
      await revokeShareToken();
      setGeneratedShareToken("");
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.saveFailed);
    }
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-5">
      <Card>
        <CardHeader>
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{copy.pageSubtitle}</div>
          <CardTitle className="mt-1 text-2xl">{copy.pageTitle}</CardTitle>
          <CardDescription className="mt-1">{copy.pageDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label={copy.privateSite}>
            <Badge variant={settings.private_site ? "default" : "outline"}>{settings.private_site ? copy.privateOn : copy.privateOff}</Badge>
          </StatCard>
          <StatCard label={copy.allowCors}>
            <Badge variant={settings.allow_cors ? "default" : "outline"}>{settings.allow_cors ? copy.corsOn : copy.corsOff}</Badge>
          </StatCard>
          <StatCard label={copy.tempShare} className="sm:col-span-2 lg:col-span-1">
            <Badge variant={settings.tempory_share_token_active ? "default" : "outline"}>{settings.tempory_share_token_active ? copy.shareGenerated : copy.shareNotGenerated}</Badge>
          </StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {submitError ? <AlertBanner variant="error">{submitError}</AlertBanner> : null}
      {copyState ? <AlertBanner variant="success">{copyState}</AlertBanner> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Globe2 className="h-4 w-4" />
              {copy.publicInfoTitle}
            </div>
            <CardTitle className="text-xl">{copy.publicInfo}</CardTitle>
            <CardDescription>{copy.publicInfoDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label={copy.siteName} inputId={siteNameFieldId}>
              <input id={siteNameFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={sitename} onChange={(event) => { dirtyFieldsRef.current.sitename = true; setSitename(event.target.value); }} />
            </Field>
            <Field label={copy.siteDesc} inputId={siteDescriptionFieldId}>
              <textarea id={siteDescriptionFieldId} className="min-h-28 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={description} onChange={(event) => { dirtyFieldsRef.current.description = true; setDescription(event.target.value); }} />
            </Field>
            <Field label={copy.scriptDomain} inputId={scriptDomainFieldId}>
              <input id={scriptDomainFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={scriptDomain} onChange={(event) => { dirtyFieldsRef.current.script_domain = true; setScriptDomain(event.target.value); }} placeholder={window.location.origin} />
            </Field>
            <div className="grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={saving} onClick={() => void handleSave({ sitename, description, script_domain: scriptDomain })}>
                {saving ? copy.saving : copy.saveBasic}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Shield className="h-4 w-4" />
              {copy.accessControlTitle}
            </div>
            <CardTitle className="text-xl">{copy.accessControl}</CardTitle>
            <CardDescription>{copy.accessControlDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <ToggleRow checked={settings.private_site} label={copy.enablePrivateSite} onChange={(checked) => void handleSave({ private_site: checked })} />
            <ToggleRow checked={settings.allow_cors} label={copy.allowCorsRequest} onChange={(checked) => void handleSave({ allow_cors: checked })} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Sparkles className="h-4 w-4" />
              {copy.tempShareTitle}
            </div>
            <CardTitle className="text-xl">{copy.tempShareSection}</CardTitle>
            <CardDescription>{copy.tempShareDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label={copy.currentShareLink} inputId={shareLinkFieldId}>
              <input id={shareLinkFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none" value={shareLink} readOnly placeholder={settings.tempory_share_token_active && !generatedShareToken ? copy.shareHidden : ""} />
            </Field>
            <p className="text-xs text-muted-foreground">{copy.shareOnceHint}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {/* review-2026-11-30 P2-22 D3: do not display stale past timestamp when token is inactive */}
              <StatCardSmall label={copy.expiryTime} value={formatExpiry(settings.tempory_share_token_active ? settings.tempory_share_token_expire_at || 0 : 0, t)} />
              <Field label={copy.durationHours} inputId={shareHoursFieldId}>
                <input id={shareHoursFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={shareHours} onChange={(event) => setShareHours(event.target.value)} />
              </Field>
            </div>
            <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <Button variant="outline" type="button" onClick={() => void handleCopyShareLink()} disabled={!shareLink}>
                <Copy className="h-4 w-4" />
                {copy.copyLink}
              </Button>
              <Button type="button" onClick={() => void handleGenerateShareLink()} disabled={saving}>
                {copy.generateLink}
              </Button>
              <Button variant="destructive" type="button" onClick={() => void handleRevokeShareLink()} disabled={saving || !settings.tempory_share_token_active}>
                {copy.revokeShare}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.customHtml}</CardTitle>
            <CardDescription>{copy.customHtmlDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label="Custom Head" inputId={customHeadFieldId}>
              <textarea id={customHeadFieldId} maxLength={MAX_CUSTOM_INJECTION_LENGTH} className="min-h-36 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={customHead} onChange={(event) => { dirtyFieldsRef.current.custom_head = true; setCustomHead(event.target.value); }} />
            </Field>
            <Field label="Custom Body" inputId={customBodyFieldId}>
              <textarea id={customBodyFieldId} maxLength={MAX_CUSTOM_INJECTION_LENGTH} className="min-h-36 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={customBody} onChange={(event) => { dirtyFieldsRef.current.custom_body = true; setCustomBody(event.target.value); }} />
            </Field>
            <div className="grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={saving} onClick={() => void handleSave({ custom_head: customHead, custom_body: customBody })}>
                {saving ? copy.saving : copy.saveCustomCode}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
