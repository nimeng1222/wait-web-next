import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { KeyRound, Pencil, Play, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { createOpenAIRelay, deleteOpenAIRelay, fetchOpenAIRelays, runCheck, updateOpenAIRelay } from "../api";
import type { OpenAIRelay, OpenAIRelayInput } from "../types";
import { OpenAIStatusBadge } from "./OpenAIStatusBadge";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";

const fieldClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

function emptyRelay(): OpenAIRelayInput {
  return { name: "", base_url: "", api_key: "", models: [""], interval_seconds: 300, timeout_seconds: 30, latency_threshold_ms: 2000, failure_threshold: 3, recovery_threshold: 2, cooldown_seconds: 1800, notification_enabled: true, recovery_notification_enabled: true, enabled: true };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-sm"><span className="font-medium text-muted-foreground">{label}</span>{children}</label>;
}

export function OpenAIModelMonitoring({ onChanged }: { onChanged?: (relays: OpenAIRelay[]) => void }) {
  const { t, lang } = useLang();
  const [relays, setRelays] = useState<OpenAIRelay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // review-2026-11-30 P2-22: render dialog-scoped errors inside ResponsiveDialog.
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<OpenAIRelay | null>(null);
  const [form, setForm] = useState<OpenAIRelayInput>(emptyRelay);
  const [busy, setBusy] = useState<string | null>(null);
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
    try {
      const next = await fetchOpenAIRelays();
      if (!mountedRef.current || seq !== reloadSeqRef.current) return null;
      setRelays(next);
      setError(null);
      return next;
    } catch (cause) {
      if (!mountedRef.current || seq !== reloadSeqRef.current) return null;
      setError(cause instanceof Error ? cause.message : t("monitoring.openai.loadError"));
      return null;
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

  function openRelay(relay?: OpenAIRelay) {
    setEditing(relay ?? null);
    setForm(relay ? {
      name: relay.name, base_url: relay.base_url, api_key: "", models: relay.checks.map((check) => check.model),
      interval_seconds: relay.interval_seconds, timeout_seconds: relay.timeout_seconds,
      latency_threshold_ms: relay.latency_threshold_ms, failure_threshold: relay.failure_threshold,
      recovery_threshold: relay.recovery_threshold, cooldown_seconds: relay.cooldown_seconds,
      notification_enabled: relay.notification_enabled, recovery_notification_enabled: relay.recovery_notification_enabled, enabled: relay.enabled,
    } : emptyRelay());
    setDialogError(null);
    setDialog(true);
  }

  function closeDialog() {
    setDialog(false);
    setDialogError(null);
    // review-2026-12-10 W-M4: clear plaintext api_key from React state immediately on close.
    setForm((prev) => ({ ...prev, api_key: "" }));
  }

  async function saveRelay() {
    setBusy(editing ? `relay:${editing.id}` : "relay:new");
    setDialogError(null);
    try {
      const payload = { ...form, models: form.models.map((model) => model.trim()).filter(Boolean) };
      if (editing) await updateOpenAIRelay(editing.id, payload); else await createOpenAIRelay(payload);
      // review-2026-12-10 W-M4: clear plaintext api_key immediately after save succeeds.
      setForm((prev) => ({ ...prev, api_key: "" }));
      setDialog(false);
      const next = await reload();
      if (next) onChanged?.(next);
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : t("monitoring.openai.saveError"));
    } finally {
      setBusy(null);
    }
  }

  async function removeRelay(relay: OpenAIRelay) {
    if (!globalThis.confirm(t("monitoring.openai.confirmDelete").replace("{name}", relay.name))) return;
    setBusy(`relay:${relay.id}`);
    try {
      await deleteOpenAIRelay(relay.id);
      const next = await reload();
      if (next) onChanged?.(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("monitoring.openai.deleteError"));
    } finally {
      setBusy(null);
    }
  }

  async function execute(checkID: number) {
    setBusy(`check:${checkID}`);
    try {
      await runCheck(checkID);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("monitoring.runError"));
    } finally {
      setBusy(null);
    }
  }

  const canSave = Boolean(form.name.trim() && form.base_url.trim() && form.models.some((model) => model.trim()) && (editing || form.api_key.trim()));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">{t("monitoring.openai.relayCount").replace("{count}", String(relays.length))}</div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void reload()}><RefreshCw className={loading ? "animate-spin" : ""} />{t("monitoring.refresh")}</Button>
          <Button type="button" size="sm" onClick={() => openRelay()}><Plus />{t("monitoring.openai.addRelay")}</Button>
        </div>
      </div>
      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {relays.map((relay) => (
        <Card key={relay.id} className="border-border/60 bg-card/70 shadow-sm">
          <CardContent className="p-0">
            <div className="flex flex-col gap-3 border-b border-border/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{relay.name}</h2><Badge variant="outline">{relay.enabled ? t("monitoring.enabled") : t("monitoring.disabled")}</Badge><Badge variant="outline">{relay.notification_enabled ? t("monitoring.notificationsEnabled") : t("monitoring.notificationsDisabled")}</Badge>{relay.api_key_configured ? <KeyRound className="h-3.5 w-3.5 text-muted-foreground" aria-label={t("monitoring.openai.keyConfigured")} /> : null}</div>
                <div className="mt-1 truncate text-xs text-muted-foreground">{relay.base_url}</div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button type="button" size="icon" variant="outline" title={t("monitoring.edit")} aria-label={t("monitoring.edit")} onClick={() => openRelay(relay)}><Pencil /></Button>
                <Button type="button" size="icon" variant="outline" title={t("monitoring.delete")} aria-label={t("monitoring.delete")} disabled={busy === `relay:${relay.id}`} onClick={() => void removeRelay(relay)}><Trash2 /></Button>
              </div>
            </div>
            <div className="divide-y divide-border/50">
              {relay.checks.map((check) => (
                <div key={check.id} className="grid min-h-16 gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center sm:px-5">
                  <div className="min-w-0"><div className="truncate text-sm font-medium">{check.model}</div><div className="mt-1 truncate text-xs text-muted-foreground">{check.last_checked_at ? new Date(check.last_checked_at).toLocaleString(lang) : t("monitoring.pending")}{check.message ? ` · ${check.message}` : ""}</div></div>
                  <OpenAIStatusBadge status={check.status} />
                  <div className="text-sm tabular-nums text-muted-foreground">{check.last_checked_at ? `${check.latency_ms} ms` : "-"}</div>
                  <Button type="button" size="icon" variant="ghost" title={t("monitoring.runNow")} aria-label={t("monitoring.runNow")} disabled={busy === `check:${check.id}` || !relay.enabled} onClick={() => void execute(check.id)}><Play /></Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
      {!loading && relays.length === 0 ? <EmptyState>{t("monitoring.openai.emptyRelays")}</EmptyState> : null}

      <ResponsiveDialog open={dialog} onClose={closeDialog} aria-labelledby="openai-relay-dialog-title" className="sm:max-w-4xl">
        <div className="max-h-[92vh] overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4"><h2 id="openai-relay-dialog-title" className="text-xl font-semibold">{editing ? t("monitoring.openai.editRelay") : t("monitoring.openai.newRelay")}</h2><Button type="button" size="icon" variant="ghost" aria-label={t("monitoring.close")} onClick={closeDialog}><X /></Button></div>
          {dialogError ? <AlertBanner variant="error" className="mt-4">{dialogError}</AlertBanner> : null}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label={t("monitoring.openai.relayName")}><input className={fieldClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
            <Field label={t("monitoring.openai.baseUrl")}><input className={fieldClass} type="url" placeholder="https://relay.example.com/v1" value={form.base_url} onChange={(event) => setForm({ ...form, base_url: event.target.value })} /></Field>
            <Field label={editing ? t("monitoring.openai.apiKeyOptional") : t("monitoring.openai.apiKey")}><input className={fieldClass} type="password" autoComplete="new-password" value={form.api_key} onChange={(event) => setForm({ ...form, api_key: event.target.value })} /></Field>
            <label className="flex items-center gap-3 self-end py-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={form.enabled} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} />{t("monitoring.enabled")}</label>
            <label className="flex items-center gap-3 self-end py-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={form.notification_enabled} onChange={(event) => setForm({ ...form, notification_enabled: event.target.checked })} />{t("monitoring.fieldNotificationEnabled")}</label>
            <label className="flex items-center gap-3 self-end py-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={form.recovery_notification_enabled} onChange={(event) => setForm({ ...form, recovery_notification_enabled: event.target.checked })} />{t("monitoring.fieldRecoveryNotificationEnabled")}</label>
          </div>
          <div className="mt-5">
            <div className="mb-2 text-sm font-medium text-muted-foreground">{t("monitoring.openai.models")}</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {form.models.map((model, index) => <div key={index} className="flex gap-2"><input className={fieldClass} aria-label={`${t("monitoring.openai.models")} ${index + 1}`} value={model} placeholder="gpt-4o-mini" onChange={(event) => setForm({ ...form, models: form.models.map((item, itemIndex) => itemIndex === index ? event.target.value : item) })} /><Button type="button" size="icon" variant="outline" aria-label={t("monitoring.openai.removeModel")} title={t("monitoring.openai.removeModel")} disabled={form.models.length === 1} onClick={() => setForm({ ...form, models: form.models.filter((_, itemIndex) => itemIndex !== index) })}><X /></Button></div>)}
            </div>
            <Button type="button" size="sm" variant="outline" className="mt-2" disabled={form.models.length >= 20} onClick={() => setForm({ ...form, models: [...form.models, ""] })}><Plus />{t("monitoring.openai.addModel")}</Button>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <NumberField label={t("monitoring.fieldInterval")} value={form.interval_seconds} min={60} max={86400} onChange={(value) => setForm({ ...form, interval_seconds: value })} />
            <NumberField label={t("monitoring.fieldTimeout")} value={form.timeout_seconds} min={1} max={30} onChange={(value) => setForm({ ...form, timeout_seconds: value })} />
            <NumberField label={t("monitoring.openai.slowThreshold")} value={form.latency_threshold_ms} min={1} max={300000} onChange={(value) => setForm({ ...form, latency_threshold_ms: value })} />
            <NumberField label={t("monitoring.fieldFailureThreshold")} value={form.failure_threshold} min={1} max={20} onChange={(value) => setForm({ ...form, failure_threshold: value })} />
            <NumberField label={t("monitoring.fieldRecoveryThreshold")} value={form.recovery_threshold} min={1} max={20} onChange={(value) => setForm({ ...form, recovery_threshold: value })} />
            <NumberField label={t("monitoring.fieldCooldown")} value={form.cooldown_seconds} min={0} max={604800} onChange={(value) => setForm({ ...form, cooldown_seconds: value })} />
          </div>
          <div className="mt-6 flex justify-end gap-2"><Button type="button" variant="outline" onClick={closeDialog}>{t("monitoring.cancel")}</Button><Button type="button" disabled={!!busy || !canSave} onClick={() => void saveRelay()}>{t("monitoring.save")}</Button></div>
        </div>
      </ResponsiveDialog>
    </div>
  );
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return <Field label={label}><input className={fieldClass} type="number" value={value} min={min} max={max} onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(next); }} /></Field>;
}
