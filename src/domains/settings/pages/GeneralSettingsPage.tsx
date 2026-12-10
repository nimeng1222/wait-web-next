import { useEffect, useMemo, useRef, useState } from "react";
import { Database, Eye, EyeOff, Globe2, KeyRound } from "lucide-react";

import { useLang } from "@/shared/i18n/LangProvider";
import { usePublicInfo } from "@/app/providers/AppStateProvider";
import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { LoadingView } from "@/shared/ui/LoadingView";
import { StatCard } from "@/shared/ui/StatCard";
import { useSiteSettings } from "../hooks/useSiteSettings";
import { testGeoIp, updateGeoIpDatabase, type GeoIpProvider } from "../api";
import type { SiteSettings } from "../types";
import { deferEffectTask } from "@/shared/utils/deferredEffect";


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
  const { t } = useLang();
  const { refresh: refreshPublicInfo } = usePublicInfo();
  const geoIpProviders: Array<{ value: GeoIpProvider; label: string }> = [
    { value: "empty", label: t("generalSettings.notUsed") },
    { value: "mmdb", label: "MaxMind" },
    { value: "geojs", label: "geojs.io" },
    { value: "ipinfo", label: "ipinfo.io" },
  ];
  const copy = {
    loadingTitle: t("generalSettings.loadingTitle"),
    loadingDesc: t("generalSettings.loadingDesc"),
    saveFallback: t("generalSettings.saveFallback"),
    sectionLabel: t("generalSettings.sectionLabel"),
    sectionTitle: t("generalSettings.sectionTitle"),
    sectionDesc: t("generalSettings.sectionDesc"),
    geoIpBadge: t("generalSettings.geoIpBadge"),
    recordBadge: t("generalSettings.recordBadge"),
    enabled: t("generalSettings.enabled"),
    disabled: t("generalSettings.disabled"),
    autoDiscoverySection: t("generalSettings.autoDiscoverySection"),
    autoDiscoveryDesc: t("generalSettings.autoDiscoveryDesc"),
    autoDiscoveryKeyLabel: t("generalSettings.autoDiscoveryKeyLabel"),
    autoDiscoveryPlaceholder: t("generalSettings.autoDiscoveryPlaceholder"),
    generateKey: t("generalSettings.generateKey"),
    generateKeyFailed: t("generalSettings.generateKeyFailed"),
    saveAutoDiscovery: t("generalSettings.saveAutoDiscovery"),
    clearAutoDiscovery: t("generalSettings.clearAutoDiscovery"),
    autoDiscoverySaved: t("generalSettings.autoDiscoverySaved"),
    autoDiscoveryCleared: t("generalSettings.autoDiscoveryCleared"),
    configured: t("generalSettings.configured"),
    secretUnchanged: t("generalSettings.secretUnchanged"),
    showSecret: t("generalSettings.showSecret"),
    hideSecret: t("generalSettings.hideSecret"),
    keyMinLength: t("generalSettings.keyMinLength"),
    geoIpSectionTitle: t("generalSettings.geoIpSectionTitle"),
    geoIpDesc: t("generalSettings.geoIpDesc"),
    enableGeoIp: t("generalSettings.enableGeoIp"),
    allowExternalGeoIp: t("generalSettings.allowExternalGeoIp"),
    externalGeoIpDesc: t("generalSettings.externalGeoIpDesc"),
    allowExternalExchangeRates: t("generalSettings.allowExternalExchangeRates"),
    externalExchangeRatesDesc: t("generalSettings.externalExchangeRatesDesc"),
    legacyGeoIpDisabled: t("generalSettings.legacyGeoIpDisabled"),
    geoIpProviderLabel: t("generalSettings.geoIpProviderLabel"),
    saveGeoIp: t("generalSettings.saveGeoIp"),
    updateGeoIpDb: t("generalSettings.updateGeoIpDb"),
    geoIpTestIpLabel: t("generalSettings.geoIpTestIpLabel"),
    geoIpTestPlaceholder: t("generalSettings.geoIpTestPlaceholder"),
    testGeoIp: t("generalSettings.testGeoIp"),
    geoIpTestFailed: t("generalSettings.geoIpTestFailed"),
    geoIpDbUpdated: t("generalSettings.geoIpDbUpdated"),
    updateGeoIpFailed: t("generalSettings.updateGeoIpFailed"),
    saving: t("generalSettings.saving"),
    updating: t("generalSettings.updating"),
    testing: t("generalSettings.testing"),
    retentionSection: t("generalSettings.retentionSection"),
    retentionDesc: t("generalSettings.retentionDesc"),
    enableRecord: t("generalSettings.enableRecord"),
    recordPreserveLabel: t("generalSettings.recordPreserveLabel"),
    pingPreserveLabel: t("generalSettings.pingPreserveLabel"),
    estimatedUsage: t("generalSettings.estimatedUsage"),
    estimatedNote: t("generalSettings.estimatedNote"),
    saveRecord: t("generalSettings.saveRecord"),
    recordPreserveError: t("generalSettings.recordPreserveError"),
  };
  const { settings, loading, error, saving, save } = useSiteSettings();
  const [autoDiscoveryKey, setAutoDiscoveryKey] = useState("");
  const [showAutoDiscoveryKey, setShowAutoDiscoveryKey] = useState(false);
  const [geoIpProvider, setGeoIpProvider] = useState<GeoIpProvider>("empty");
  const [recordPreserveTime, setRecordPreserveTime] = useState("720");
  const [pingRecordPreserveTime, setPingRecordPreserveTime] = useState("24");
  const [geoIpQuery, setGeoIpQuery] = useState("");
  const [geoIpResult, setGeoIpResult] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);
  const [testingGeoIp, setTestingGeoIp] = useState(false);
  const [updatingGeoIp, setUpdatingGeoIp] = useState(false);
  // review-2026-11-30 P2-22 / N25: preserve unsaved form edits across post-mutation reloads.
  const dirtyFieldsRef = useRef<Partial<Record<"geo_ip_provider" | "record_preserve_time" | "ping_record_preserve_time", boolean>>>({});

  useEffect(() => {
    if (loading) {
      return undefined;
    }
    return deferEffectTask(() => {
      if (!dirtyFieldsRef.current.geo_ip_provider) {
        setGeoIpProvider((settings.geo_ip_provider as GeoIpProvider) || "empty");
      }
      if (!dirtyFieldsRef.current.record_preserve_time) {
        setRecordPreserveTime(String(settings.record_preserve_time ?? 720));
      }
      if (!dirtyFieldsRef.current.ping_record_preserve_time) {
        setPingRecordPreserveTime(String(settings.ping_record_preserve_time ?? 24));
      }
    });
  }, [loading, settings]);

  const expectedUsage = useMemo(() => {
    const recordHours = Number.parseInt(recordPreserveTime, 10);
    const pingHours = Number.parseInt(pingRecordPreserveTime, 10);

    if (Number.isNaN(recordHours) || Number.isNaN(pingHours) || recordHours < 0 || pingHours < 0) {
      return "0 B";
    }

    return calculateExpectedUsage(pingHours, recordHours);
  }, [pingRecordPreserveTime, recordPreserveTime]);

  async function handleSave(input: Partial<SiteSettings>, fallback = copy.saveFallback): Promise<boolean> {
    setSubmitError(null);
    setActionState(null);

    try {
      await save(input);
      if ("geo_ip_provider" in input) dirtyFieldsRef.current.geo_ip_provider = false;
      if ("record_preserve_time" in input) dirtyFieldsRef.current.record_preserve_time = false;
      if ("ping_record_preserve_time" in input) dirtyFieldsRef.current.ping_record_preserve_time = false;
      if (input.allow_external_exchange_rates !== undefined) await refreshPublicInfo();
      return true;
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : fallback);
      return false;
    }
  }

  async function handleAutoDiscoverySave() {
    const nextValue = autoDiscoveryKey.trim();
    if (!nextValue) {
      return;
    }

    // review-2026-12-10 W-M4: match backend 16-character minimum for auto_discovery_key.
    if (nextValue.length < 16) {
      setSubmitError(copy.keyMinLength);
      return;
    }

    const ok = await handleSave({ auto_discovery_key: nextValue });
    if (ok) {
      // Clear plaintext immediately after save so secrets never linger in the DOM.
      setAutoDiscoveryKey("");
      setShowAutoDiscoveryKey(false);
      setActionState(copy.autoDiscoverySaved);
    }
  }

  async function handleClearAutoDiscoveryKey() {
    const ok = await handleSave({ auto_discovery_key: "" });
    if (ok) {
      setAutoDiscoveryKey("");
      setShowAutoDiscoveryKey(false);
      setActionState(copy.autoDiscoveryCleared);
    }
  }

  function handleGenerateKey() {
    setSubmitError(null);

    try {
      setAutoDiscoveryKey(createAutoDiscoveryKey(24));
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
          <StatCard label={copy.geoIpBadge}>
            <Badge variant={settings.geo_ip_enabled ? "default" : "outline"}>{settings.geo_ip_enabled ? copy.enabled : copy.disabled}</Badge>
          </StatCard>
          <StatCard label={copy.recordBadge}>
            <Badge variant={settings.record_enabled ? "default" : "outline"}>{settings.record_enabled ? copy.enabled : copy.disabled}</Badge>
          </StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {submitError ? <AlertBanner variant="error">{submitError}</AlertBanner> : null}
      {actionState ? <AlertBanner variant="success">{actionState}</AlertBanner> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="h-full border-border/60 bg-card/70 shadow-sm backdrop-blur flex flex-col">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium text-primary">
                <KeyRound className="h-4 w-4" />
                {copy.autoDiscoverySection}
              </div>
              {settings.auto_discovery_key_configured ? <Badge variant="outline">{copy.configured}</Badge> : null}
            </div>
            <CardTitle className="text-xl">{copy.autoDiscoverySection}</CardTitle>
            <CardDescription>{copy.autoDiscoveryDesc}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <div className="grid gap-2 text-sm">
              <label htmlFor="general-auto-discovery-key" className="font-medium text-muted-foreground">{copy.autoDiscoveryKeyLabel}</label>
              <div className="flex items-center gap-2">
                <input
                  id="general-auto-discovery-key"
                  type={showAutoDiscoveryKey ? "text" : "password"}
                  autoComplete="new-password"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  value={autoDiscoveryKey}
                  onChange={(event) => setAutoDiscoveryKey(event.target.value)}
                  placeholder={settings.auto_discovery_key_configured ? copy.secretUnchanged : copy.autoDiscoveryPlaceholder}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-11 w-11 shrink-0 rounded-xl"
                  aria-label={showAutoDiscoveryKey ? copy.hideSecret : copy.showSecret}
                  onClick={() => setShowAutoDiscoveryKey((prev) => !prev)}
                >
                  {showAutoDiscoveryKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <div className="mt-auto grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <Button variant="outline" type="button" onClick={handleGenerateKey}>{copy.generateKey}</Button>
              <Button
                variant="outline"
                type="button"
                disabled={saving || !settings.auto_discovery_key_configured}
                onClick={() => void handleClearAutoDiscoveryKey()}
              >
                {copy.clearAutoDiscovery}
              </Button>
              <Button type="button" disabled={saving || !autoDiscoveryKey.trim()} onClick={() => void handleAutoDiscoverySave()}>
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
            <ToggleRow checked={settings.geo_ip_allow_external ?? false} label={copy.allowExternalGeoIp} onChange={(checked) => void handleSave({ geo_ip_allow_external: checked })} />
            <p className="text-sm text-muted-foreground">{copy.externalGeoIpDesc}</p>
            <ToggleRow checked={settings.allow_external_exchange_rates ?? false} label={copy.allowExternalExchangeRates} onChange={(checked) => void handleSave({ allow_external_exchange_rates: checked })} />
            <p className="text-sm text-muted-foreground">{copy.externalExchangeRatesDesc}</p>
            <Field label={copy.geoIpProviderLabel}>
              <select className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={geoIpProvider} onChange={(event) => { dirtyFieldsRef.current.geo_ip_provider = true; setGeoIpProvider(event.target.value as GeoIpProvider); }}>
                {geoIpProvider === "ip-api" ? <option value="ip-api" disabled>{copy.legacyGeoIpDisabled}</option> : null}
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
                <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={recordPreserveTime} onChange={(event) => { dirtyFieldsRef.current.record_preserve_time = true; setRecordPreserveTime(event.target.value); }} />
              </Field>
              <Field label={copy.pingPreserveLabel}>
                <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={pingRecordPreserveTime} onChange={(event) => { dirtyFieldsRef.current.ping_record_preserve_time = true; setPingRecordPreserveTime(event.target.value); }} />
              </Field>
            </div>
            <StatCard label={copy.estimatedUsage} valueClassName="text-lg">
              {expectedUsage}
              <div className="mt-1 text-sm font-normal text-muted-foreground">{copy.estimatedNote}</div>
            </StatCard>
            <div className="mt-auto grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={saving} onClick={() => void handleRecordSave()}>{saving ? copy.saving : copy.saveRecord}</Button>
            </div>
          </CardContent>
        </Card>
      </div>

    </div>
  );
}
