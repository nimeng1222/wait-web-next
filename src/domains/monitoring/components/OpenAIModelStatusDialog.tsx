import { useEffect, useState } from "react";
import { Clock3, Gauge, RefreshCw, X } from "lucide-react";
import { fetchOpenAIStatus } from "../api";
import type { OpenAIModelStatusView, OpenAIStatusResponse } from "../types";
import { OpenAIStatusBadge } from "./OpenAIStatusBadge";
import { openAIStatusDotClass } from "./openAIStatusStyles";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Button } from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { cn } from "@/shared/utils/cn";

function metric(value: number | null, suffix: string) {
  return value === null ? "-" : `${value}${suffix}`;
}

function validSelection(data: OpenAIStatusResponse, current: string | null) {
  if (current && data.relays.some((relay) => relay.models.some((model) => `${relay.id}:${model.id}` === current))) {
    return current;
  }
  const relay = data.relays.find((item) => item.models.length > 0);
  return relay?.models[0] ? `${relay.id}:${relay.models[0].id}` : null;
}

export function OpenAIModelStatusDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang } = useLang();
  const [data, setData] = useState<OpenAIStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const load = async (initial: boolean) => {
      if (initial) setLoading(true); else setRefreshing(true);
      try {
        const next = await fetchOpenAIStatus();
        if (!cancelled) {
          setData(next);
          setError(null);
          setSelectedKey((current) => validSelection(next, current));
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : t("monitoring.openai.loadError"));
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };
    void load(true);
    const timer = window.setInterval(() => void load(false), 60000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, t]);

  const selected = (() => {
    if (!data || !selectedKey) return null;
    for (const relay of data.relays) {
      const model = relay.models.find((item) => `${relay.id}:${item.id}` === selectedKey);
      if (model) return { relayName: relay.name, model };
    }
    return null;
  })();

  return (
    <ResponsiveDialog open={open} onClose={onClose} aria-labelledby="openai-status-dialog-title" className="sm:max-w-5xl">
      <div className="flex max-h-[92vh] min-h-[24rem] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-border/60 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Gauge className="h-5 w-5 text-primary" />
              <h2 id="openai-status-dialog-title" className="truncate text-lg font-semibold">{t("monitoring.openai.frontTitle")}</h2>
            </div>
            {data ? <p className="mt-1 text-xs text-muted-foreground">{t("monitoring.openai.updatedAt")}: {new Date(data.generated_at).toLocaleString(lang)}</p> : null}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button type="button" size="icon" variant="ghost" aria-label={t("monitoring.refresh")} title={t("monitoring.refresh")} disabled={refreshing} onClick={() => {
              setRefreshing(true);
              void fetchOpenAIStatus().then((next) => { setData(next); setSelectedKey((current) => validSelection(next, current)); setError(null); }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : t("monitoring.openai.loadError"))).finally(() => setRefreshing(false));
            }}><RefreshCw className={refreshing ? "animate-spin" : ""} /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label={t("monitoring.close")} onClick={onClose}><X /></Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
          {loading && !data ? <div className="flex min-h-56 items-center justify-center text-sm text-muted-foreground"><RefreshCw className="mr-2 h-4 w-4 animate-spin" />{t("monitoring.openai.loading")}</div> : null}
          {!loading && data?.relays.length === 0 ? <EmptyState>{t("monitoring.openai.emptyStatus")}</EmptyState> : null}
          {data ? (
            <div className="divide-y divide-border/60">
              {data.relays.map((relay) => (
                <section key={relay.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="min-w-0 truncate text-sm font-semibold">{relay.name}</h3>
                    {!relay.enabled ? <OpenAIStatusBadge status="disabled" /> : null}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {relay.models.map((model) => {
                      const key = `${relay.id}:${model.id}`;
                      const active = selectedKey === key;
                      return (
                        <button key={model.id} type="button" aria-pressed={active} className={cn("grid min-h-20 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors", active ? "border-primary bg-primary/5" : "border-border/60 bg-background/50 hover:bg-muted/60")} onClick={() => setSelectedKey(key)}>
                          <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-full", openAIStatusDotClass(model.status))} />
                          <span className="min-w-0"><span className="block truncate text-sm font-medium">{model.model}</span><span className="mt-1 block text-xs text-muted-foreground">{model.last_checked_at ? `${model.latency_ms} ms` : "-"}</span></span>
                          <OpenAIStatusBadge status={model.status} className="px-1.5" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : null}

          {selected ? <ModelDetails relayName={selected.relayName} model={selected.model} /> : null}
        </div>
      </div>
    </ResponsiveDialog>
  );
}

function ModelDetails({ relayName, model }: { relayName: string; model: OpenAIModelStatusView }) {
  const { t, lang } = useLang();
  return (
    <section className="mt-5 border-t border-border/60 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0"><div className="truncate text-sm font-semibold">{relayName} / {model.model}</div>{model.message ? <div className="mt-1 text-xs text-muted-foreground">{model.message}</div> : null}</div>
        <OpenAIStatusBadge status={model.status} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <Metric label={t("monitoring.openai.availability24h")} value={metric(model.availability_24h, "%")} />
        <Metric label={t("monitoring.openai.availability7d")} value={metric(model.availability_7d, "%")} />
        <Metric label={t("monitoring.openai.p95Latency")} value={metric(model.p95_latency_24h, " ms")} />
        <Metric label={t("monitoring.lastCheck")} value={model.last_checked_at ? new Date(model.last_checked_at).toLocaleString(lang) : "-"} />
      </dl>
      <div className="mt-4 flex items-center gap-2 text-xs font-medium text-muted-foreground"><Clock3 className="h-3.5 w-3.5" />{t("monitoring.openai.recentChecks")}</div>
      <div className="mt-2 flex min-h-6 flex-wrap gap-1" aria-label={t("monitoring.openai.recentChecks")}>
        {model.recent_results.map((result) => <span key={`${result.checked_at}-${result.latency_ms}`} className={cn("h-5 w-2 rounded-sm", openAIStatusDotClass(result.status))} title={`${new Date(result.checked_at).toLocaleString(lang)} · ${result.latency_ms} ms · ${t(`monitoring.openai.status.${result.status}`)}`} />)}
        {model.recent_results.length === 0 ? <span className="text-xs text-muted-foreground">-</span> : null}
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-semibold">{value}</dd></div>;
}
