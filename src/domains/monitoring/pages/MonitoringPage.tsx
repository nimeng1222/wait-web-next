import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BrainCircuit, CalendarClock, Pencil, Play, Plus, RefreshCw, Trash2, X } from "lucide-react";
import {
  createCheck, createMaintenanceWindow, deleteCheck, deleteMaintenanceWindow, fetchCheckResults, fetchChecks,
  fetchMaintenanceWindows, fetchOpenAIRelays, runCheck, updateCheck, updateMaintenanceWindow,
} from "../api";
import type { MaintenanceWindow, MaintenanceWindowInput, OpenAIRelay, SyntheticCheck, SyntheticCheckInput, SyntheticResult } from "../types";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { useNodeDirectory } from "@/domains/home/hooks/useHomeNodes";
import { OpenAIModelMonitoring } from "../components/OpenAIModelMonitoring";
import { CertificateBadge } from "../components/CertificateBadge";
import {
  certificateState, checkMayExposeCertificate, checkStatusBadgeClass, checkStatusBadgeVariant,
  checkStatusLabelKey, checkStatusTone,
} from "../components/certificateStatus";

const fieldClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

const emptyCheck: SyntheticCheckInput = {
  name: "", type: "http", target: "", method: "GET", expected_status: 200, expected_value: "",
  dns_record_type: "A", tls_warn_days: 14, interval_seconds: 60, timeout_seconds: 10,
  failure_threshold: 3, recovery_threshold: 2, cooldown_seconds: 1800, notification_enabled: true, recovery_notification_enabled: true, enabled: true,
};

function localDateValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function newWindow(): MaintenanceWindowInput {
  const start = new Date(Date.now() + 3600000);
  const end = new Date(start.getTime() + 3600000);
  return { name: "", starts_at: localDateValue(start), ends_at: localDateValue(end), check_ids: [], node_uuids: [], enabled: true };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-sm"><span className="font-medium text-muted-foreground">{label}</span>{children}</label>;
}

function numberValue(raw: string, fallback: number) {
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function buildOpenAITargets(relays: OpenAIRelay[]) {
  return relays.flatMap((relay) => relay.checks.map((check) => ({ id: check.id, name: `${relay.name} / ${check.model}` })));
}

// Only checks whose probe can observe a certificate are queried, and each lookup is
// isolated: certificate display is supplementary, so a failed read must not hide the
// check list or the rest of the page.
async function loadCertificates(checks: SyntheticCheck[]): Promise<Map<number, SyntheticResult | null>> {
  const entries = await Promise.all(checks.filter(checkMayExposeCertificate).map(async (check) => {
    try {
      const results = await fetchCheckResults(check.id, 1);
      return [check.id, results[0] ?? null] as const;
    } catch {
      return [check.id, null] as const;
    }
  }));
  return new Map(entries);
}

export function MonitoringPage() {
  const { t, lang } = useLang();
  const { nodes } = useNodeDirectory();
  const [tab, setTab] = useState<"checks" | "openai" | "maintenance">("checks");
  const [checks, setChecks] = useState<SyntheticCheck[]>([]);
  const [windows, setWindows] = useState<MaintenanceWindow[]>([]);
  const [certificates, setCertificates] = useState<Map<number, SyntheticResult | null>>(() => new Map());
  const [openAITargets, setOpenAITargets] = useState<Array<{ id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [busyID, setBusyID] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkDialog, setCheckDialog] = useState(false);
  const [editingCheck, setEditingCheck] = useState<SyntheticCheck | null>(null);
  const [checkForm, setCheckForm] = useState<SyntheticCheckInput>(emptyCheck);
  // review-2026-11-30 P2-22: render modal-scoped errors inside each ResponsiveDialog.
  const [checkDialogError, setCheckDialogError] = useState<string | null>(null);
  const [windowDialog, setWindowDialog] = useState(false);
  const [editingWindow, setEditingWindow] = useState<MaintenanceWindow | null>(null);
  const [windowForm, setWindowForm] = useState<MaintenanceWindowInput>(newWindow);
  const [windowDialogError, setWindowDialogError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // review-2026-11-30 P3: guard overlapping reloads and post-unmount updates.
  const reloadSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      reloadSeqRef.current += 1;
    };
  }, []);

  const reload = useCallback(async () => {
    const seq = ++reloadSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const [nextChecks, nextWindows, nextRelays] = await Promise.all([fetchChecks(), fetchMaintenanceWindows(), fetchOpenAIRelays()]);
      if (!mountedRef.current || seq !== reloadSeqRef.current) return;
      setChecks(nextChecks);
      setWindows(nextWindows);
      setOpenAITargets(buildOpenAITargets(nextRelays));
      const nextCertificates = await loadCertificates(nextChecks);
      if (!mountedRef.current || seq !== reloadSeqRef.current) return;
      setCertificates(nextCertificates);
    } catch (cause) {
      if (!mountedRef.current || seq !== reloadSeqRef.current) return;
      setError(cause instanceof Error ? cause.message : t("monitoring.loadError"));
    } finally {
      if (mountedRef.current && seq === reloadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [t]);

  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  function openCheck(check?: SyntheticCheck) {
    setEditingCheck(check ?? null);
    setCheckForm(check ? {
      name: check.name, type: check.type, target: check.target, method: check.method,
      expected_status: check.expected_status, expected_value: check.expected_value,
      dns_record_type: check.dns_record_type, tls_warn_days: check.tls_warn_days,
      interval_seconds: check.interval_seconds, timeout_seconds: check.timeout_seconds,
      failure_threshold: check.failure_threshold, recovery_threshold: check.recovery_threshold,
      cooldown_seconds: check.cooldown_seconds, notification_enabled: check.notification_enabled, recovery_notification_enabled: check.recovery_notification_enabled, enabled: check.enabled,
    } : { ...emptyCheck });
    setCheckDialogError(null);
    setCheckDialog(true);
  }

  function closeCheckDialog() {
    setCheckDialog(false);
    setCheckDialogError(null);
  }

  function openWindow(window?: MaintenanceWindow) {
    setEditingWindow(window ?? null);
    setWindowForm(window ? {
      name: window.name, starts_at: localDateValue(new Date(window.starts_at)), ends_at: localDateValue(new Date(window.ends_at)),
      check_ids: [...window.check_ids], node_uuids: [...window.node_uuids], enabled: window.enabled,
    } : newWindow());
    setWindowDialogError(null);
    setWindowDialog(true);
  }

  function closeWindowDialog() {
    setWindowDialog(false);
    setWindowDialogError(null);
  }

  async function saveCheck() {
    setBusyID(editingCheck?.id ?? 0);
    setCheckDialogError(null);
    try {
      if (editingCheck) await updateCheck(editingCheck.id, checkForm); else await createCheck(checkForm);
      setCheckDialog(false);
      await reload();
    } catch (cause) {
      setCheckDialogError(cause instanceof Error ? cause.message : t("monitoring.saveError"));
    } finally { setBusyID(null); }
  }

  async function removeCheck(check: SyntheticCheck) {
    if (!window.confirm(t("monitoring.confirmDelete").replace("{name}", check.name))) return;
    setBusyID(check.id);
    try { await deleteCheck(check.id); await reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : t("monitoring.deleteError")); }
    finally { setBusyID(null); }
  }

  async function executeCheck(check: SyntheticCheck) {
    setBusyID(check.id);
    setError(null);
    try { await runCheck(check.id); await reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : t("monitoring.runError")); }
    finally { setBusyID(null); }
  }

  async function saveWindow() {
    setBusyID(editingWindow?.id ?? 0);
    setWindowDialogError(null);
    const start = new Date(windowForm.starts_at);
    const end = new Date(windowForm.ends_at);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      setWindowDialogError(t("monitoring.windowTimeError"));
      setBusyID(null);
      return;
    }
    const payload = { ...windowForm, starts_at: start.toISOString(), ends_at: end.toISOString() };
    try {
      if (editingWindow) await updateMaintenanceWindow(editingWindow.id, payload); else await createMaintenanceWindow(payload);
      setWindowDialog(false);
      await reload();
    } catch (cause) { setWindowDialogError(cause instanceof Error ? cause.message : t("monitoring.windowSaveError")); }
    finally { setBusyID(null); }
  }

  async function removeWindow(window: MaintenanceWindow) {
    if (!globalThis.confirm(t("monitoring.windowConfirmDelete").replace("{name}", window.name))) return;
    setBusyID(window.id);
    try { await deleteMaintenanceWindow(window.id); await reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : t("monitoring.windowDeleteError")); }
    finally { setBusyID(null); }
  }

  if (loading && checks.length === 0 && windows.length === 0) {
    return <LoadingView title={t("monitoring.loadingTitle")} description={t("monitoring.loadingDesc")} />;
  }

  const maintenanceTargets = [...checks.map((check) => ({ id: check.id, name: check.name })), ...openAITargets];

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div><div className="text-sm font-medium text-primary">{t("monitoring.section")}</div><CardTitle className="mt-2 text-3xl">{t("monitoring.title")}</CardTitle><CardDescription className="mt-2">{t("monitoring.description")}</CardDescription></div>
          {tab !== "openai" ? <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => void reload()} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} />{t("monitoring.refresh")}</Button>
            <Button type="button" onClick={() => tab === "checks" ? openCheck() : openWindow()}><Plus />{tab === "checks" ? t("monitoring.addCheck") : t("monitoring.addWindow")}</Button>
          </div> : null}
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant={tab === "checks" ? "default" : "outline"} onClick={() => setTab("checks")}>{t("monitoring.tabChecks")} {checks.length}</Button>
          <Button type="button" size="sm" variant={tab === "openai" ? "default" : "outline"} onClick={() => setTab("openai")}><BrainCircuit />{t("monitoring.tabOpenAI")}</Button>
          <Button type="button" size="sm" variant={tab === "maintenance" ? "default" : "outline"} onClick={() => setTab("maintenance")}><CalendarClock />{t("monitoring.tabMaintenance")} {windows.length}</Button>
        </CardContent>
      </Card>
      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}

      {tab === "checks" ? (
        <div className="grid gap-3">
          {checks.map((check) => {
            const tone = checkStatusTone(check);
            const certificate = certificateState(certificates.get(check.id)?.certificate_ends ?? null, check.tls_warn_days, now);
            return (
            <Card key={check.id} className="border-border/60 bg-card/70 shadow-sm">
              <CardContent className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{check.name}</h2><Badge variant="outline">{check.type.toUpperCase()}</Badge><Badge variant={checkStatusBadgeVariant(tone)} className={checkStatusBadgeClass(tone) || undefined}>{t(checkStatusLabelKey(tone))}</Badge><CertificateBadge state={certificate} /><Badge variant="outline">{check.notification_enabled ? t("monitoring.notificationsEnabled") : t("monitoring.notificationsDisabled")}</Badge></div>
                  <p className="mt-2 break-all text-sm text-muted-foreground">{check.target}</p>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                    <span>{t("monitoring.interval")}: {check.interval_seconds}s</span><span>{t("monitoring.latency")}: {check.last_checked_at ? `${check.last_latency_ms}ms` : "-"}</span><span>{t("monitoring.failures")}: {check.consecutive_failures}/{check.failure_threshold}</span><span>{t("monitoring.lastCheck")}: {check.last_checked_at ? new Date(check.last_checked_at).toLocaleString(lang) : "-"}</span>
                  </div>
                  {check.last_message ? <p className="mt-2 break-words text-xs text-muted-foreground">{check.last_message}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2 lg:justify-end">
                  <Button type="button" size="icon" variant="outline" title={t("monitoring.runNow")} aria-label={t("monitoring.runNow")} disabled={busyID === check.id} onClick={() => void executeCheck(check)}><Play /></Button>
                  <Button type="button" size="icon" variant="outline" title={t("monitoring.edit")} aria-label={t("monitoring.edit")} onClick={() => openCheck(check)}><Pencil /></Button>
                  <Button type="button" size="icon" variant="outline" title={t("monitoring.delete")} aria-label={t("monitoring.delete")} disabled={busyID === check.id} onClick={() => void removeCheck(check)}><Trash2 /></Button>
                </div>
              </CardContent>
            </Card>
            );
          })}
          {checks.length === 0 ? <EmptyState>{t("monitoring.emptyChecks")}</EmptyState> : null}
        </div>
      ) : tab === "openai" ? (
        <OpenAIModelMonitoring onChanged={(nextRelays) => setOpenAITargets(buildOpenAITargets(nextRelays))} />
      ) : (
        <div className="grid gap-3">
          {windows.map((window) => {
            const starts = new Date(window.starts_at).getTime(); const ends = new Date(window.ends_at).getTime(); const active = window.enabled && starts <= now && ends >= now; const expired = ends < now;
            return <Card key={window.id} className="border-border/60 bg-card/70 shadow-sm"><CardContent className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{window.name}</h2><Badge variant={active ? "default" : "outline"}>{!window.enabled ? t("monitoring.disabled") : active ? t("monitoring.active") : expired ? t("monitoring.expired") : t("monitoring.scheduled")}</Badge></div><div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground"><span>{new Date(window.starts_at).toLocaleString(lang)} - {new Date(window.ends_at).toLocaleString(lang)}</span>{window.check_ids.length === 0 && window.node_uuids.length === 0 ? <span>{t("monitoring.globalScope")}</span> : <>{window.check_ids.length > 0 ? <span>{t("monitoring.selectedChecks").replace("{count}", String(window.check_ids.length))}</span> : null}{window.node_uuids.length > 0 ? <span>{t("monitoring.selectedNodes").replace("{count}", String(window.node_uuids.length))}</span> : null}</>}</div></div><div className="flex gap-2 lg:justify-end"><Button type="button" size="icon" variant="outline" title={t("monitoring.edit")} aria-label={t("monitoring.edit")} onClick={() => openWindow(window)}><Pencil /></Button><Button type="button" size="icon" variant="outline" title={t("monitoring.delete")} aria-label={t("monitoring.delete")} disabled={busyID === window.id} onClick={() => void removeWindow(window)}><Trash2 /></Button></div></CardContent></Card>;
          })}
          {windows.length === 0 ? <EmptyState>{t("monitoring.emptyWindows")}</EmptyState> : null}
        </div>
      )}

      <ResponsiveDialog open={checkDialog} onClose={closeCheckDialog} aria-labelledby="check-dialog-title" className="sm:max-w-4xl">
        <div className="max-h-[92vh] overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4"><div><h2 id="check-dialog-title" className="text-xl font-semibold">{editingCheck ? t("monitoring.editCheck") : t("monitoring.newCheck")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("monitoring.checkDialogDesc")}</p></div><Button type="button" size="icon" variant="ghost" aria-label={t("monitoring.close")} onClick={closeCheckDialog}><X /></Button></div>
          {checkDialogError ? <AlertBanner variant="error" className="mt-4">{checkDialogError}</AlertBanner> : null}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label={t("monitoring.fieldName")}><input className={fieldClass} value={checkForm.name} onChange={(e) => setCheckForm({ ...checkForm, name: e.target.value })} /></Field>
            <Field label={t("monitoring.fieldType")}><select className={fieldClass} value={checkForm.type} onChange={(e) => setCheckForm({ ...checkForm, type: e.target.value as SyntheticCheckInput["type"] })}><option value="http">HTTP</option><option value="tcp">TCP</option><option value="dns">DNS</option><option value="tls">TLS</option></select></Field>
            <Field label={t("monitoring.fieldTarget")}><input className={fieldClass} value={checkForm.target} placeholder={checkForm.type === "http" ? "https://example.com/health" : checkForm.type === "dns" ? "example.com" : "example.com:443"} onChange={(e) => setCheckForm({ ...checkForm, target: e.target.value })} /></Field>
            {checkForm.type === "http" ? <><Field label={t("monitoring.fieldMethod")}><select className={fieldClass} value={checkForm.method} onChange={(e) => setCheckForm({ ...checkForm, method: e.target.value as "GET" | "HEAD" })}><option>GET</option><option>HEAD</option></select></Field><Field label={t("monitoring.fieldStatus")}><input className={fieldClass} type="number" value={checkForm.expected_status} onChange={(e) => setCheckForm({ ...checkForm, expected_status: numberValue(e.target.value, 200) })} /></Field><Field label={t("monitoring.fieldExpectedValue")}><input className={fieldClass} value={checkForm.expected_value} onChange={(e) => setCheckForm({ ...checkForm, expected_value: e.target.value })} /></Field></> : null}
            {checkForm.type === "dns" ? <><Field label={t("monitoring.fieldDNSRecord")}><select className={fieldClass} value={checkForm.dns_record_type} onChange={(e) => setCheckForm({ ...checkForm, dns_record_type: e.target.value as SyntheticCheckInput["dns_record_type"] })}>{["A", "AAAA", "CNAME", "TXT", "MX"].map((value) => <option key={value}>{value}</option>)}</select></Field><Field label={t("monitoring.fieldExpectedValue")}><input className={fieldClass} value={checkForm.expected_value} onChange={(e) => setCheckForm({ ...checkForm, expected_value: e.target.value })} /></Field></> : null}
            {checkForm.type === "tls" ? <Field label={t("monitoring.fieldTLSWarn")}><input className={fieldClass} type="number" value={checkForm.tls_warn_days} onChange={(e) => setCheckForm({ ...checkForm, tls_warn_days: numberValue(e.target.value, 14) })} /></Field> : null}
            <Field label={t("monitoring.fieldInterval")}><input className={fieldClass} type="number" min="10" value={checkForm.interval_seconds} onChange={(e) => setCheckForm({ ...checkForm, interval_seconds: numberValue(e.target.value, 60) })} /></Field>
            <Field label={t("monitoring.fieldTimeout")}><input className={fieldClass} type="number" min="1" max="30" value={checkForm.timeout_seconds} onChange={(e) => setCheckForm({ ...checkForm, timeout_seconds: numberValue(e.target.value, 10) })} /></Field>
            <Field label={t("monitoring.fieldFailureThreshold")}><input className={fieldClass} type="number" min="1" max="20" value={checkForm.failure_threshold} onChange={(e) => setCheckForm({ ...checkForm, failure_threshold: numberValue(e.target.value, 3) })} /></Field>
            <Field label={t("monitoring.fieldRecoveryThreshold")}><input className={fieldClass} type="number" min="1" max="20" value={checkForm.recovery_threshold} onChange={(e) => setCheckForm({ ...checkForm, recovery_threshold: numberValue(e.target.value, 2) })} /></Field>
            <Field label={t("monitoring.fieldCooldown")}><input className={fieldClass} type="number" min="0" value={checkForm.cooldown_seconds} onChange={(e) => setCheckForm({ ...checkForm, cooldown_seconds: numberValue(e.target.value, 1800) })} /></Field>
            <label className="flex items-center gap-3 self-end py-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={checkForm.enabled} onChange={(e) => setCheckForm({ ...checkForm, enabled: e.target.checked })} />{t("monitoring.enabled")}</label>
            <label className="flex items-center gap-3 self-end py-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={checkForm.notification_enabled} onChange={(e) => setCheckForm({ ...checkForm, notification_enabled: e.target.checked })} />{t("monitoring.fieldNotificationEnabled")}</label>
            <label className="flex items-center gap-3 self-end py-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={checkForm.recovery_notification_enabled} onChange={(e) => setCheckForm({ ...checkForm, recovery_notification_enabled: e.target.checked })} />{t("monitoring.fieldRecoveryNotificationEnabled")}</label>
          </div>
          <div className="mt-6 flex justify-end gap-2"><Button type="button" variant="outline" onClick={closeCheckDialog}>{t("monitoring.cancel")}</Button><Button type="button" disabled={busyID !== null || !checkForm.name.trim() || !checkForm.target.trim()} onClick={() => void saveCheck()}>{t("monitoring.save")}</Button></div>
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog open={windowDialog} onClose={closeWindowDialog} aria-labelledby="window-dialog-title">
        <div className="max-h-[92vh] overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4"><div><h2 id="window-dialog-title" className="text-xl font-semibold">{editingWindow ? t("monitoring.editWindow") : t("monitoring.newWindow")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("monitoring.windowDialogDesc")}</p></div><Button type="button" size="icon" variant="ghost" aria-label={t("monitoring.close")} onClick={closeWindowDialog}><X /></Button></div>
          {windowDialogError ? <AlertBanner variant="error" className="mt-4">{windowDialogError}</AlertBanner> : null}
          <div className="mt-5 grid gap-4 sm:grid-cols-2"><Field label={t("monitoring.fieldName")}><input className={fieldClass} value={windowForm.name} onChange={(e) => setWindowForm({ ...windowForm, name: e.target.value })} /></Field><label className="flex items-center gap-3 self-end py-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={windowForm.enabled} onChange={(e) => setWindowForm({ ...windowForm, enabled: e.target.checked })} />{t("monitoring.enabled")}</label><Field label={t("monitoring.windowStart")}><input className={fieldClass} type="datetime-local" value={windowForm.starts_at} onChange={(e) => setWindowForm({ ...windowForm, starts_at: e.target.value })} /></Field><Field label={t("monitoring.windowEnd")}><input className={fieldClass} type="datetime-local" value={windowForm.ends_at} onChange={(e) => setWindowForm({ ...windowForm, ends_at: e.target.value })} /></Field></div>
          <div className="mt-5"><div className="text-sm font-medium">{t("monitoring.windowScope")}</div><p className="mt-1 text-xs text-muted-foreground">{t("monitoring.windowScopeDesc")}</p><div className="mt-4 text-xs font-semibold uppercase text-muted-foreground">{t("monitoring.windowCheckScope")}</div><div className="mt-2 grid max-h-44 gap-2 overflow-y-auto sm:grid-cols-2">{maintenanceTargets.map((check) => <label key={check.id} className="flex items-center gap-3 rounded-md border border-border/60 px-3 py-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={windowForm.check_ids.includes(String(check.id))} onChange={(e) => setWindowForm({ ...windowForm, check_ids: e.target.checked ? [...windowForm.check_ids, String(check.id)] : windowForm.check_ids.filter((id) => id !== String(check.id)) })} /><span className="min-w-0 truncate">{check.name}</span></label>)}</div><div className="mt-4 text-xs font-semibold uppercase text-muted-foreground">{t("monitoring.windowNodeScope")}</div><div className="mt-2 grid max-h-44 gap-2 overflow-y-auto sm:grid-cols-2">{nodes.map((node) => <label key={node.uuid} className="flex items-center gap-3 rounded-md border border-border/60 px-3 py-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={windowForm.node_uuids.includes(node.uuid)} onChange={(e) => setWindowForm({ ...windowForm, node_uuids: e.target.checked ? [...windowForm.node_uuids, node.uuid] : windowForm.node_uuids.filter((uuid) => uuid !== node.uuid) })} /><span className="min-w-0 truncate">{node.name || node.uuid}</span></label>)}</div></div>
          <div className="mt-6 flex justify-end gap-2"><Button type="button" variant="outline" onClick={closeWindowDialog}>{t("monitoring.cancel")}</Button><Button type="button" disabled={busyID !== null || !windowForm.name.trim() || !windowForm.starts_at || !windowForm.ends_at} onClick={() => void saveWindow()}>{t("monitoring.save")}</Button></div>
        </div>
      </ResponsiveDialog>
    </div>
  );
}
