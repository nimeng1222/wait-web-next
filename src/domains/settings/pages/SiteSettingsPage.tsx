import { useEffect, useMemo, useState } from "react";
import { Copy, Globe2, Shield, Sparkles } from "lucide-react";

import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { useSiteSettings } from "../hooks/useSiteSettings";
import type { SiteSettings } from "../types";

const MAX_CUSTOM_INJECTION_LENGTH = 16_384;

function formatExpiry(unixSeconds: number, lang: string) {
  if (!unixSeconds) {
    return lang === "zh" ? "未生成" : "Not generated";
  }

  return new Date(unixSeconds * 1000).toLocaleString();
}

function buildShareLink(token: string) {
  if (!token) {
    return "";
  }

  return `${window.location.origin}/?temp_key=${token}`;
}

function createTempKey(length = 8) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let result = "";

  for (let index = 0; index < length; index += 1) {
    result += chars.charAt(bytes[index] % chars.length);
  }

  return result;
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
  const { lang } = useLang();
  const copy = lang === "zh"
    ? {
        loadingTitle: "正在加载站点设置",
        loadingDesc: "正在读取站点基础信息与访问控制配置。",
        pageTitle: "站点设置",
        pageSubtitle: "Site Settings",
        pageDesc: "管理公开站点名称、访问控制、临时分享和自定义注入代码。",
        privateSite: "私有站点",
        privateOn: "已开启",
        privateOff: "已关闭",
        allowCors: "允许跨域",
        corsOn: "已开启",
        corsOff: "已关闭",
        tempShare: "临时分享",
        shareGenerated: "已生成",
        shareNotGenerated: "未生成",
        publicInfo: "基础信息",
        publicInfoTitle: "Public Info",
        publicInfoDesc: "修改公开站点名称、描述和脚本域名。",
        siteName: "站点名称",
        siteDesc: "站点描述",
        scriptDomain: "脚本域名",
        saveBasic: "保存基础信息",
        saving: "保存中...",
        accessControl: "访问控制",
        accessControlTitle: "Access Control",
        accessControlDesc: "控制私有站点、访客 IP 暴露和跨域访问。",
        enablePrivateSite: "启用私有站点",
        showIpToGuest: "向访客页面展示 IP 地址",
        allowCorsRequest: "允许跨域请求",
        tempShareSection: "临时访问分享",
        tempShareTitle: "Temporary Share",
        tempShareDesc: "生成带 `temp_key` 的临时访问链接，供私有站点临时对外查看。",
        currentShareLink: "当前分享链接",
        expiryTime: "过期时间",
        durationHours: "有效时长（小时）",
        copyLink: "复制链接",
        generateLink: "生成链接",
        revokeShare: "撤销分享",
        customHtml: "自定义 HTML",
        customHtmlDesc: "仅允许保存受限的 Head / Body HTML；脚本标签、事件属性、javascript: URL 与外链资源会被拒绝。",
        saveCustomCode: "保存自定义代码",
        copiedLink: "已复制临时访问链接",
        copyFailed: "复制失败",
        saveFailed: "保存站点设置失败",
      }
    : {
        loadingTitle: "Loading site settings",
        loadingDesc: "Reading site configuration and access control settings.",
        pageTitle: "Site Settings",
        pageSubtitle: "Site Settings",
        pageDesc: "Manage public site name, access control, temporary sharing, and custom injected code.",
        privateSite: "Private Site",
        privateOn: "Enabled",
        privateOff: "Disabled",
        allowCors: "CORS",
        corsOn: "Enabled",
        corsOff: "Disabled",
        tempShare: "Temp Share",
        shareGenerated: "Generated",
        shareNotGenerated: "Not generated",
        publicInfo: "Public Info",
        publicInfoTitle: "Public Info",
        publicInfoDesc: "Modify public site name, description, and script domain.",
        siteName: "Site Name",
        siteDesc: "Site Description",
        scriptDomain: "Script Domain",
        saveBasic: "Save Basic Info",
        saving: "Saving...",
        accessControl: "Access Control",
        accessControlTitle: "Access Control",
        accessControlDesc: "Control private site, visitor IP exposure, and CORS access.",
        enablePrivateSite: "Enable private site",
        showIpToGuest: "Show IP address to visitors",
        allowCorsRequest: "Allow CORS requests",
        tempShareSection: "Temporary Share",
        tempShareTitle: "Temporary Share",
        tempShareDesc: "Generate a temporary access link with `temp_key` for private site viewing.",
        currentShareLink: "Current share link",
        expiryTime: "Expires at",
        durationHours: "Duration (hours)",
        copyLink: "Copy Link",
        generateLink: "Generate Link",
        revokeShare: "Revoke Share",
        customHtml: "Custom HTML",
        customHtmlDesc: "Only restricted Head / Body HTML is allowed; script tags, event attributes, javascript: URLs, and external resources are rejected.",
        saveCustomCode: "Save Custom Code",
        copiedLink: "Copied temporary access link",
        copyFailed: "Copy failed",
        saveFailed: "Failed to save site settings",
      };
  const { settings, loading, error, saving, save } = useSiteSettings();
  const [sitename, setSitename] = useState("");
  const [description, setDescription] = useState("");
  const [scriptDomain, setScriptDomain] = useState("");
  const [customHead, setCustomHead] = useState("");
  const [customBody, setCustomBody] = useState("");
  const [shareHours, setShareHours] = useState("1");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<string | null>(null);

  useEffect(() => {
    setSitename(settings.sitename || "");
    setDescription(settings.description || "");
    setScriptDomain(settings.script_domain || "");
    setCustomHead(settings.custom_head || "");
    setCustomBody(settings.custom_body || "");
  }, [settings]);

  const shareLink = useMemo(() => buildShareLink(settings.tempory_share_token || ""), [settings.tempory_share_token]);
  const siteNameFieldId = "site-settings-name";
  const siteDescriptionFieldId = "site-settings-description";
  const scriptDomainFieldId = "site-settings-script-domain";
  const shareLinkFieldId = "site-settings-share-link";
  const shareHoursFieldId = "site-settings-share-hours";
  const customHeadFieldId = "site-settings-custom-head";
  const customBodyFieldId = "site-settings-custom-body";

  async function handleSave(input: Partial<SiteSettings>) {
    setSubmitError(null);

    try {
      await save(input);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.saveFailed);
    }
  }

  async function handleCopyShareLink() {
    if (!shareLink) {
      return;
    }

    try {
      await navigator.clipboard.writeText(shareLink);
      setCopyState(copy.copiedLink);
    } catch {
      setCopyState(copy.copyFailed);
    }
  }

  async function handleGenerateShareLink() {
    const hours = Math.max(1, Number.parseInt(shareHours, 10) || 1);
    await handleSave({
      tempory_share_token: createTempKey(),
      tempory_share_token_expire_at: Math.floor(Date.now() / 1000) + hours * 3600,
    });
  }

  async function handleRevokeShareLink() {
    await handleSave({
      tempory_share_token: "",
      tempory_share_token_expire_at: 0,
    });
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.pageSubtitle}</div>
          <CardTitle className="mt-2 text-3xl">{copy.pageTitle}</CardTitle>
          <CardDescription className="mt-2">{copy.pageDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.privateSite}</div>
            <div className="mt-2"><Badge variant={settings.private_site ? "default" : "outline"}>{settings.private_site ? copy.privateOn : copy.privateOff}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.allowCors}</div>
            <div className="mt-2"><Badge variant={settings.allow_cors ? "default" : "outline"}>{settings.allow_cors ? copy.corsOn : copy.corsOff}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.tempShare}</div>
            <div className="mt-2"><Badge variant={settings.tempory_share_token ? "default" : "outline"}>{settings.tempory_share_token ? copy.shareGenerated : copy.shareNotGenerated}</Badge></div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}
      {copyState ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{copyState}</div> : null}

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
              <input id={siteNameFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={sitename} onChange={(event) => setSitename(event.target.value)} />
            </Field>
            <Field label={copy.siteDesc} inputId={siteDescriptionFieldId}>
              <textarea id={siteDescriptionFieldId} className="min-h-28 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={description} onChange={(event) => setDescription(event.target.value)} />
            </Field>
            <Field label={copy.scriptDomain} inputId={scriptDomainFieldId}>
              <input id={scriptDomainFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={scriptDomain} onChange={(event) => setScriptDomain(event.target.value)} placeholder={window.location.origin} />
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
            <ToggleRow checked={settings.send_ip_addr_to_guest} label={copy.showIpToGuest} onChange={(checked) => void handleSave({ send_ip_addr_to_guest: checked })} />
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
              <input id={shareLinkFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none" value={shareLink} readOnly />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.expiryTime}</div>
                <div className="mt-2 text-sm font-semibold text-foreground">{formatExpiry(settings.tempory_share_token_expire_at || 0, lang)}</div>
              </div>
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
              <Button variant="destructive" type="button" onClick={() => void handleRevokeShareLink()} disabled={saving || !settings.tempory_share_token}>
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
              <textarea id={customHeadFieldId} maxLength={MAX_CUSTOM_INJECTION_LENGTH} className="min-h-36 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={customHead} onChange={(event) => setCustomHead(event.target.value)} />
            </Field>
            <Field label="Custom Body" inputId={customBodyFieldId}>
              <textarea id={customBodyFieldId} maxLength={MAX_CUSTOM_INJECTION_LENGTH} className="min-h-36 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={customBody} onChange={(event) => setCustomBody(event.target.value)} />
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
