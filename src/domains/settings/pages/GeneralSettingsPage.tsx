import { useEffect, useMemo, useState } from "react";
import { Database, Globe2, KeyRound, Radar, Shield } from "lucide-react";

import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { useSiteSettings } from "../hooks/useSiteSettings";
import { testGeoIp, updateGeoIpDatabase, type GeoIpProvider } from "../api";
import type { SiteSettings } from "../types";


function formatBytes(value: number) {
  if (value <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = value;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function calculateExpectedUsage(pingPreserveTime: number, recordPreserveTime: number) {
  const totalPingBytes = pingPreserveTime * 3600;

  if (recordPreserveTime <= 4) {
    return formatBytes(totalPingBytes + recordPreserveTime * 1024 * 60);
  }

  const firstHoursBytes = 4 * 1024 * 60;
  const remainingBytes = (recordPreserveTime - 4) * 4 * 1024;
  return formatBytes(totalPingBytes + firstHoursBytes + remainingBytes);
}

function createAutoDiscoveryKey(length = 24) {
  if (length <= 0) {
    return "";
  }

  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  const cryptoApi = globalThis.crypto;
  const threshold = 256 - (256 % chars.length);
  const buffer = new Uint8Array(length * 2);

  if (!cryptoApi?.getRandomValues) {
    throw new Error("Secure random generator is unavailable");
  }

  while (result.length < length) {
    cryptoApi.getRandomValues(buffer);

    for (const value of buffer) {
      if (value >= threshold) {
        continue;
      }
      result += chars.charAt(value % chars.length);
      if (result.length === length) {
        break;
      }
    }
  }

  return result;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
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

export function GeneralSettingsPage() {
  const { lang } = useLang();
  const geoIpProviders: Array<{ value: GeoIpProvider; label: string }> = [
    { value: "empty", label: lang === "zh" ? "不使用" : "Not used" },
    { value: "mmdb", label: "MaxMind" },
    { value: "ip-api", label: "ip-api.com" },
    { value: "geojs", label: "geojs.io" },
    { value: "ipinfo", label: "ipinfo.io" },
  ];
  const copy = lang === "zh" ? {
    loadingTitle: "正在加载通用设置",
    loadingDesc: "正在读取自动发现、GeoIP 与记录保留配置。",
    saveFallback: "保存通用设置失败",
    sectionLabel: "通用设置",
    sectionTitle: "通用设置",
    sectionDesc: "管理自动发现、GeoIP、记录保留和哪吒兼容相关配置。",
    geoIpBadge: "GeoIP",
    recordBadge: "记录功能",
    nezhaBadge: "哪吒兼容",
    enabled: "已启用",
    disabled: "未启用",
    autoDiscoverySection: "自动发现",
    autoDiscoveryDesc: "用于客户端自动注册或发现流程，可手动输入或快速生成随机密钥。",
    autoDiscoveryKeyLabel: "自动发现密钥",
    autoDiscoveryPlaceholder: "至少 12 个字符",
    generateKey: "生成随机密钥",
    generateKeyFailed: "无法生成安全随机密钥",
    saveAutoDiscovery: "保存自动发现密钥",
    keyMinLength: "自动发现密钥至少需要 12 个字符",
    geoIpSectionTitle: "GeoIP",
    geoIpDesc: "控制归属地解析、提供商选择、数据库更新与查询测试。",
    enableGeoIp: "启用 GeoIP 解析",
    geoIpProviderLabel: "GeoIP 提供商",
    saveGeoIp: "保存 GeoIP 配置",
    updateGeoIpDb: "更新 GeoIP 数据库",
    geoIpTestIpLabel: "GeoIP 测试 IP",
    geoIpTestPlaceholder: "1.1.1.1 或 2606:4700:4700::1111",
    testGeoIp: "测试 GeoIP",
    geoIpTestFailed: "GeoIP 测试失败",
    geoIpDbUpdated: "GeoIP 数据库已更新",
    updateGeoIpFailed: "更新 GeoIP 数据库失败",
    saving: "保存中...",
    updating: "更新中...",
    testing: "测试中...",
    retentionSection: "记录保留",
    retentionDesc: "控制历史记录采集开关、记录保留时长和预计存储占用。",
    enableRecord: "启用记录功能",
    recordPreserveLabel: "记录保留时长（小时）",
    pingPreserveLabel: "Ping 记录保留时长（小时）",
    estimatedUsage: "预计占用",
    estimatedNote: "按旧版页面的估算规则计算，仅作为粗略参考。",
    saveRecord: "保存记录设置",
    recordPreserveError: "记录保留时长必须是非负整数",
    nezhaSection: "哪吒兼容",
    nezhaDesc: "保留兼容监听开关和监听地址配置，便于继续对接旧 agent / 兼容端。",
    enableNezha: "启用哪吒兼容模式",
    listenAddressLabel: "监听地址",
    listenPlaceholder: "0.0.0.0:5555",
    saveNezha: "保存哪吒兼容设置",
    safetySection: "敏感能力控制",
    safetyDesc: "对远程执行与网页终端提供独立总开关。默认保持开启，关闭后后端会直接拒绝新的敏感操作请求。",
    remoteExecLabel: "允许远程执行",
    terminalAccessLabel: "允许网页终端",
    safetyHint: "适合在维护窗口、受限环境或仅需观测不需远程控制时临时关闭。",
  } : {
    loadingTitle: "Loading General Settings",
    loadingDesc: "Reading auto discovery, GeoIP and record retention configuration.",
    saveFallback: "Failed to save general settings",
    sectionLabel: "General Settings",
    sectionTitle: "General Settings",
    sectionDesc: "Manage auto discovery, GeoIP, record retention and Nezha compatibility configuration.",
    geoIpBadge: "GeoIP",
    recordBadge: "Records",
    nezhaBadge: "Nezha Compat",
    enabled: "Enabled",
    disabled: "Disabled",
    autoDiscoverySection: "Auto Discovery",
    autoDiscoveryDesc: "Used for client auto-registration or discovery. Manually enter or generate a random key.",
    autoDiscoveryKeyLabel: "Auto Discovery Key",
    autoDiscoveryPlaceholder: "At least 12 characters",
    generateKey: "Generate Random Key",
    generateKeyFailed: "Failed to generate a secure random key",
    saveAutoDiscovery: "Save Auto Discovery Key",
    keyMinLength: "Auto discovery key must be at least 12 characters",
    geoIpSectionTitle: "GeoIP",
    geoIpDesc: "Control location resolution, provider selection, database updates and query testing.",
    enableGeoIp: "Enable GeoIP Resolution",
    geoIpProviderLabel: "GeoIP Provider",
    saveGeoIp: "Save GeoIP Configuration",
    updateGeoIpDb: "Update GeoIP Database",
    geoIpTestIpLabel: "GeoIP Test IP",
    geoIpTestPlaceholder: "1.1.1.1 or 2606:4700:4700::1111",
    testGeoIp: "Test GeoIP",
    geoIpTestFailed: "GeoIP test failed",
    geoIpDbUpdated: "GeoIP database updated",
    updateGeoIpFailed: "Failed to update GeoIP database",
    saving: "Saving...",
    updating: "Updating...",
    testing: "Testing...",
    retentionSection: "Retention",
    retentionDesc: "Control record collection, retention periods and estimated storage usage.",
    enableRecord: "Enable Records",
    recordPreserveLabel: "Record Retention (hours)",
    pingPreserveLabel: "Ping Retention (hours)",
    estimatedUsage: "Estimated Usage",
    estimatedNote: "Calculated using legacy estimation rules, for rough reference only.",
    saveRecord: "Save Record Settings",
    recordPreserveError: "Record retention must be a non-negative integer",
    nezhaSection: "Nezha Compatibility",
    nezhaDesc: "Retain compatibility listen switch and address for legacy agent integration.",
    enableNezha: "Enable Nezha Compatibility Mode",
    listenAddressLabel: "Listen Address",
    listenPlaceholder: "0.0.0.0:5555",
    saveNezha: "Save Nezha Compatibility Settings",
    safetySection: "Sensitive Capability Controls",
    safetyDesc: "Provide independent master switches for remote execution and web terminal access. They stay enabled by default, and the backend rejects new sensitive requests after disablement.",
    remoteExecLabel: "Allow Remote Execution",
    terminalAccessLabel: "Allow Web Terminal",
    safetyHint: "Useful during maintenance windows, restricted environments, or read-only operation periods.",
  };
  const { settings, loading, error, saving, save } = useSiteSettings();
  const [autoDiscoveryKey, setAutoDiscoveryKey] = useState("");
  const [geoIpProvider, setGeoIpProvider] = useState<GeoIpProvider>("empty");
  const [recordPreserveTime, setRecordPreserveTime] = useState("720");
  const [pingRecordPreserveTime, setPingRecordPreserveTime] = useState("24");
  const [nezhaCompatListen, setNezhaCompatListen] = useState("");
  const [geoIpQuery, setGeoIpQuery] = useState("");
  const [geoIpResult, setGeoIpResult] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);
  const [testingGeoIp, setTestingGeoIp] = useState(false);
  const [updatingGeoIp, setUpdatingGeoIp] = useState(false);

  useEffect(() => {
    setAutoDiscoveryKey(settings.auto_discovery_key || "");
    setGeoIpProvider((settings.geo_ip_provider as GeoIpProvider) || "empty");
    setRecordPreserveTime(String(settings.record_preserve_time || 720));
    setPingRecordPreserveTime(String(settings.ping_record_preserve_time || 24));
    setNezhaCompatListen(settings.nezha_compat_listen || "");
  }, [settings]);

  const expectedUsage = useMemo(() => {
    const recordHours = Number.parseInt(recordPreserveTime, 10);
    const pingHours = Number.parseInt(pingRecordPreserveTime, 10);

    if (Number.isNaN(recordHours) || Number.isNaN(pingHours) || recordHours < 0 || pingHours < 0) {
      return "0 B";
    }

    return calculateExpectedUsage(pingHours, recordHours);
  }, [pingRecordPreserveTime, recordPreserveTime]);

  async function handleSave(input: Partial<SiteSettings>, fallback = copy.saveFallback) {
    setSubmitError(null);
    setActionState(null);

    try {
      await save(input);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : fallback);
    }
  }

  async function handleAutoDiscoverySave() {
    const nextValue = autoDiscoveryKey.trim();

    if (nextValue && nextValue.length < 12) {
      setSubmitError(copy.keyMinLength);
      return;
    }

    await handleSave({ auto_discovery_key: nextValue });
  }

  function handleGenerateKey() {
    setSubmitError(null);

    try {
      setAutoDiscoveryKey(createAutoDiscoveryKey());
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : copy.generateKeyFailed);
    }
  }

  async function handleRecordSave() {
    const recordHours = Number.parseInt(recordPreserveTime, 10);
    const pingHours = Number.parseInt(pingRecordPreserveTime, 10);

    if (Number.isNaN(recordHours) || Number.isNaN(pingHours) || recordHours < 0 || pingHours < 0) {
      setSubmitError(copy.recordPreserveError);
      return;
    }

    await handleSave({
      record_preserve_time: recordHours,
      ping_record_preserve_time: pingHours,
    });
  }

  async function handleGeoIpTest() {
    setTestingGeoIp(true);
    setSubmitError(null);
    setActionState(null);

    try {
      const result = await testGeoIp(geoIpQuery);
      setGeoIpResult(JSON.stringify(result, null, 2));
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.geoIpTestFailed);
      setGeoIpResult(null);
    } finally {
      setTestingGeoIp(false);
    }
  }

  async function handleGeoIpDatabaseUpdate() {
    setUpdatingGeoIp(true);
    setSubmitError(null);
    setActionState(null);

    try {
      await updateGeoIpDatabase();
      setActionState(copy.geoIpDbUpdated);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.updateGeoIpFailed);
    } finally {
      setUpdatingGeoIp(false);
    }
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.sectionLabel}</div>
          <CardTitle className="mt-2 text-3xl">{copy.sectionTitle}</CardTitle>
          <CardDescription className="mt-2">{copy.sectionDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.geoIpBadge}</div>
            <div className="mt-2"><Badge variant={settings.geo_ip_enabled ? "default" : "outline"}>{settings.geo_ip_enabled ? copy.enabled : copy.disabled}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.recordBadge}</div>
            <div className="mt-2"><Badge variant={settings.record_enabled ? "default" : "outline"}>{settings.record_enabled ? copy.enabled : copy.disabled}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.nezhaBadge}</div>
            <div className="mt-2"><Badge variant={settings.nezha_compat_enabled ? "default" : "outline"}>{settings.nezha_compat_enabled ? copy.enabled : copy.disabled}</Badge></div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}
      {actionState ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{actionState}</div> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="h-full border-border/60 bg-card/70 shadow-sm backdrop-blur flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <KeyRound className="h-4 w-4" />
              {copy.autoDiscoverySection}
            </div>
            <CardTitle className="text-xl">{copy.autoDiscoverySection}</CardTitle>
            <CardDescription>{copy.autoDiscoveryDesc}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <Field label={copy.autoDiscoveryKeyLabel}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={autoDiscoveryKey} onChange={(event) => setAutoDiscoveryKey(event.target.value)} placeholder={copy.autoDiscoveryPlaceholder} />
            </Field>
            <div className="mt-auto grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <Button variant="outline" type="button" onClick={handleGenerateKey}>{copy.generateKey}</Button>
              <Button type="button" disabled={saving} onClick={() => void handleAutoDiscoverySave()}>
                {saving ? copy.saving : copy.saveAutoDiscovery}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="h-full border-border/60 bg-card/70 shadow-sm backdrop-blur flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Globe2 className="h-4 w-4" />
              {copy.geoIpSectionTitle}
            </div>
            <CardTitle className="text-xl">{copy.geoIpSectionTitle}</CardTitle>
            <CardDescription>{copy.geoIpDesc}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <ToggleRow checked={settings.geo_ip_enabled} label={copy.enableGeoIp} onChange={(checked) => void handleSave({ geo_ip_enabled: checked })} />
            <Field label={copy.geoIpProviderLabel}>
              <select className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={geoIpProvider} onChange={(event) => setGeoIpProvider(event.target.value as GeoIpProvider)}>
                {geoIpProviders.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={saving} onClick={() => void handleSave({ geo_ip_provider: geoIpProvider })}>{saving ? copy.saving : copy.saveGeoIp}</Button>
              <Button variant="outline" type="button" disabled={updatingGeoIp} onClick={() => void handleGeoIpDatabaseUpdate()}>{updatingGeoIp ? copy.updating : copy.updateGeoIpDb}</Button>
            </div>
            <Field label={copy.geoIpTestIpLabel}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={geoIpQuery} onChange={(event) => setGeoIpQuery(event.target.value)} placeholder={copy.geoIpTestPlaceholder} />
            </Field>
            {geoIpResult ? <pre className="overflow-x-auto rounded-2xl border border-border/60 bg-background/70 p-4 text-xs text-foreground">{geoIpResult}</pre> : null}
            <div className="mt-auto grid gap-2 sm:flex sm:justify-end">
              <Button variant="outline" type="button" disabled={testingGeoIp} onClick={() => void handleGeoIpTest()}>{testingGeoIp ? copy.testing : copy.testGeoIp}</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="h-full border-border/60 bg-card/70 shadow-sm backdrop-blur flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Database className="h-4 w-4" />
              {copy.retentionSection}
            </div>
            <CardTitle className="text-xl">{copy.retentionSection}</CardTitle>
            <CardDescription>{copy.retentionDesc}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <ToggleRow checked={settings.record_enabled} label={copy.enableRecord} onChange={(checked) => void handleSave({ record_enabled: checked })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={copy.recordPreserveLabel}>
                <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={recordPreserveTime} onChange={(event) => setRecordPreserveTime(event.target.value)} />
              </Field>
              <Field label={copy.pingPreserveLabel}>
                <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={pingRecordPreserveTime} onChange={(event) => setPingRecordPreserveTime(event.target.value)} />
              </Field>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.estimatedUsage}</div>
              <div className="mt-2 text-lg font-semibold text-foreground">{expectedUsage}</div>
              <div className="mt-1 text-sm text-muted-foreground">{copy.estimatedNote}</div>
            </div>
            <div className="mt-auto grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={saving} onClick={() => void handleRecordSave()}>{saving ? copy.saving : copy.saveRecord}</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="h-full border-border/60 bg-card/70 shadow-sm backdrop-blur flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Radar className="h-4 w-4" />
              {copy.nezhaSection}
            </div>
            <CardTitle className="text-xl">{copy.nezhaSection}</CardTitle>
            <CardDescription>{copy.nezhaDesc}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <ToggleRow checked={settings.nezha_compat_enabled} label={copy.enableNezha} onChange={(checked) => void handleSave({ nezha_compat_enabled: checked })} />
            <Field label={copy.listenAddressLabel}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={nezhaCompatListen} onChange={(event) => setNezhaCompatListen(event.target.value)} placeholder={copy.listenPlaceholder} />
            </Field>
            <div className="mt-auto grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={saving} onClick={() => void handleSave({ nezha_compat_listen: nezhaCompatListen })}>{saving ? copy.saving : copy.saveNezha}</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <Shield className="h-4 w-4" />
            {copy.safetySection}
          </div>
          <CardTitle className="text-xl">{copy.safetySection}</CardTitle>
          <CardDescription>{copy.safetyDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ToggleRow checked={settings.allow_remote_exec} label={copy.remoteExecLabel} onChange={(checked) => void handleSave({ allow_remote_exec: checked })} />
          <ToggleRow checked={settings.allow_terminal_access} label={copy.terminalAccessLabel} onChange={(checked) => void handleSave({ allow_terminal_access: checked })} />
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 text-sm text-muted-foreground">
            {copy.safetyHint}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
