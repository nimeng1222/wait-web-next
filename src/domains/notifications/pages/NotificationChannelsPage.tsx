import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Route, Waypoints } from "lucide-react";

import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { Badge } from "@/shared/ui/Badge";
import {
  deleteNotificationChannel,
  fetchNotificationChannels,
  saveNotificationChannel,
  type NotificationChannelInventory,
  type NotificationChannelRoute,
  type NotificationChannelSource,
} from "@/domains/settings/api";

type ChannelForm = {
  source: string;
  ruleID: string;
  enabled: boolean;
  providers: string[];
  escalation_providers: string[];
  escalation_minutes: string;
  cooldown_seconds: string;
};

const emptyForm: ChannelForm = {
  source: "",
  ruleID: "",
  enabled: true,
  providers: [],
  escalation_providers: [],
  escalation_minutes: "0",
  cooldown_seconds: "0",
};

const maxEscalationMinutes = 10080;
const maxCooldownSeconds = 86400;

// 只有 load / synthetic 存在"具体规则"概念（任务 id / 探测 id），其余来源
// 的 rule_id 输入没有意义，直接隐藏。
const ruleOverrideSources = new Set(["load", "synthetic"]);

// 占用按 (source, rule_id) 精确判重：非覆盖来源只有默认链（rule_id 空）一个槽位，
// 已被占用则不再出现在新建下拉；load/synthetic 存在"具体规则"概念，rule_id 可任取，
// 同一 source 下仍可继续新增默认链或其他规则覆盖（完全相同的 (source, rule_id) 由
// 提交时精确判重拦截）。编辑时锁定源。
function availableSources(inventory: NotificationChannelInventory | null, editing: NotificationChannelRoute | null) {
  const routes = inventory?.routes ?? [];
  return (inventory?.sources ?? []).filter((source) => {
    if (editing?.source === source) {
      return true;
    }
    const sourceRoutes = routes.filter((route) => route.source === source);
    if (sourceRoutes.length === 0) {
      return true;
    }
    if (ruleOverrideSources.has(source)) {
      return true;
    }
    return !sourceRoutes.some((route) => (route.rule_id ?? "") === "");
  });
}

function mapRouteToForm(route: NotificationChannelRoute): ChannelForm {
  return {
    source: route.source,
    ruleID: route.rule_id ?? "",
    enabled: route.enabled,
    providers: [...route.providers],
    escalation_providers: [...route.escalation_providers],
    escalation_minutes: String(route.escalation_minutes ?? 0),
    cooldown_seconds: String(route.cooldown_seconds ?? 0),
  };
}

function moveWithin(values: string[], index: number, delta: number) {
  const target = index + delta;
  if (index < 0 || target < 0 || target >= values.length) {
    return values;
  }
  const next = [...values];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

function ProviderOrderEditor({
  available,
  selected,
  onSelect,
  selectedTitle,
  availableTitle,
  moveUpLabel,
  moveDownLabel,
  emptyLabel,
}: {
  available: string[];
  selected: string[];
  onSelect: (next: string[]) => void;
  selectedTitle: string;
  availableTitle: string;
  moveUpLabel: string;
  moveDownLabel: string;
  emptyLabel: string;
}) {
  function toggle(name: string) {
    if (selected.includes(name)) {
      onSelect(selected.filter((item) => item !== name));
      return;
    }
    onSelect([...selected, name]);
  }

  const unselected = available.filter((name) => !selected.includes(name));

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="grid gap-2">
        <div className="text-sm font-medium text-foreground">{selectedTitle}</div>
        {selected.length === 0 ? <div className="text-sm text-muted-foreground">{emptyLabel}</div> : null}
        {selected.map((name, index) => (
          <div key={name} className="flex items-center justify-between gap-2 rounded-2xl border border-border/60 bg-background/70 px-3 py-2 text-sm">
            <span className="truncate">
              <span className="mr-2 text-muted-foreground">{index + 1}.</span>
              {name}
            </span>
            <span className="flex shrink-0 gap-1">
              <Button variant="ghost" size="sm" type="button" aria-label={moveUpLabel} disabled={index === 0} onClick={() => onSelect(moveWithin(selected, index, -1))}>↑</Button>
              <Button variant="ghost" size="sm" type="button" aria-label={moveDownLabel} disabled={index === selected.length - 1} onClick={() => onSelect(moveWithin(selected, index, 1))}>↓</Button>
              <Button variant="ghost" size="sm" type="button" onClick={() => toggle(name)}>✕</Button>
            </span>
          </div>
        ))}
      </div>
      <div className="grid gap-2">
        <div className="text-sm font-medium text-foreground">{availableTitle}</div>
        {unselected.length === 0 ? <div className="text-sm text-muted-foreground">{emptyLabel}</div> : null}
        {unselected.map((name) => (
          <label key={name} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-background/70 px-3 py-2 text-sm">
            <input type="checkbox" checked={false} onChange={() => toggle(name)} />
            <span className="truncate">{name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function Field({ label, children, help }: { label: string; children: React.ReactNode; help?: string }) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      {children}
      {help ? <span className="text-sm text-muted-foreground">{help}</span> : null}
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

export function NotificationChannelsPage() {
  const { t } = useLang();
  const copy = useMemo(
    () => ({
      loadingTitle: t("notificationChannels.loading.title"),
      loadingDesc: t("notificationChannels.loading.desc"),
      subtitle: t("notificationChannels.subtitle"),
      title: t("notificationChannels.title"),
      description: t("notificationChannels.description"),
      addRule: t("notificationChannels.addRule"),
      edit: t("notificationChannels.edit"),
      delete: t("notificationChannels.delete"),
      noRules: t("notificationChannels.noRules"),
      legacyHint: t("notificationChannels.legacyHint"),
      channelsLink: t("notificationChannels.channelsLink"),
      colSource: t("notificationChannels.colSource"),
      colProviders: t("notificationChannels.colProviders"),
      colEscalation: t("notificationChannels.colEscalation"),
      colMinutes: t("notificationChannels.colMinutes"),
      colCooldown: t("notificationChannels.colCooldown"),
      colStatus: t("notificationChannels.colStatus"),
      colActions: t("notificationChannels.colActions"),
      enabled: t("notificationChannels.enabled"),
      disabled: t("notificationChannels.disabled"),
      loadError: t("notificationChannels.loadError"),
      saveError: t("notificationChannels.saveError"),
      deleteError: t("notificationChannels.deleteError"),
      confirmDelete: (source: string) => t("notificationChannels.confirmDelete").replace("{source}", source),
      createDialogTitle: t("notificationChannels.createDialogTitle"),
      editDialogTitle: t("notificationChannels.editDialogTitle"),
      dialogDesc: t("notificationChannels.dialogDesc"),
      close: t("notificationChannels.close"),
      fieldSource: t("notificationChannels.fieldSource"),
      fieldSourceDesc: t("notificationChannels.fieldSourceDesc"),
      fieldEnabled: t("notificationChannels.fieldEnabled"),
      fieldProviders: t("notificationChannels.fieldProviders"),
      fieldProvidersDesc: t("notificationChannels.fieldProvidersDesc"),
      selectedTitle: t("notificationChannels.selectedTitle"),
      availableTitle: t("notificationChannels.availableTitle"),
      moveUp: t("notificationChannels.moveUp"),
      moveDown: t("notificationChannels.moveDown"),
      emptyProviders: t("notificationChannels.emptyProviders"),
      fieldEscalation: t("notificationChannels.fieldEscalation"),
      fieldEscalationDesc: t("notificationChannels.fieldEscalationDesc"),
      fieldMinutes: t("notificationChannels.fieldMinutes"),
      fieldCooldown: t("notificationChannels.fieldCooldown"),
      cancel: t("notificationChannels.cancel"),
      saving: t("notificationChannels.saving"),
      save: t("notificationChannels.save"),
      fieldRuleID: t("notificationChannels.fieldRuleID"),
      fieldRuleIDDesc: t("notificationChannels.fieldRuleIDDesc"),
      ruleIDError: t("notificationChannels.ruleIDError"),
      duplicateRouteError: t("notificationChannels.duplicateRouteError"),
      selectSourceError: t("notificationChannels.selectSourceError"),
      selectProvidersError: t("notificationChannels.selectProvidersError"),
      minutesError: t("notificationChannels.minutesError"),
      cooldownError: t("notificationChannels.cooldownError"),
      escalationWithoutMinutesError: t("notificationChannels.escalationWithoutMinutesError"),
      sourceLabel: (source: string) => {
        const key = `notificationChannels.source.${source}`;
        const label = t(key);
        return label === key ? source : label;
      },
    }),
    [t],
  );

  const [inventory, setInventory] = useState<NotificationChannelInventory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  // review-2026-11-30 P2-22: render dialog-scoped errors inside ResponsiveDialog.
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<NotificationChannelRoute | null>(null);
  const [form, setForm] = useState<ChannelForm>(emptyForm);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setInventory(await fetchNotificationChannels());
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.loadError);
    } finally {
      setLoading(false);
    }
  }, [copy.loadError]);

  useEffect(() => deferEffectTask(() => {
    void reload();
  }), [reload]);

  const providerNames = useMemo(() => (inventory?.providers ?? []).map((provider) => provider.name), [inventory]);

  function openCreateDialog() {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
    setDialogError(null);
  }

  function openEditDialog(route: NotificationChannelRoute) {
    setEditing(route);
    setForm(mapRouteToForm(route));
    setDialogOpen(true);
    setDialogError(null);
  }

  function closeDialog() {
    setDialogOpen(false);
    setDialogError(null);
  }

  async function handleSubmit() {
    if (!form.source) {
      setDialogError(copy.selectSourceError);
      return;
    }
    const ruleID = ruleOverrideSources.has(form.source) ? form.ruleID.trim() : "";
    if (!/^\d{1,20}$/.test(ruleID) && ruleID !== "") {
      setDialogError(copy.ruleIDError);
      return;
    }
    // (source, rule_id) 精确判重：完全相同的组合不允许重复创建（后端会静默覆盖）。
    const duplicate = (inventory?.routes ?? []).some(
      (route) => route.source === form.source && (route.rule_id ?? "") === ruleID && route.id !== editing?.id,
    );
    if (duplicate) {
      setDialogError(copy.duplicateRouteError);
      return;
    }
    if (form.providers.length === 0) {
      setDialogError(copy.selectProvidersError);
      return;
    }
    const minutes = Number.parseInt(form.escalation_minutes, 10);
    if (Number.isNaN(minutes) || minutes < 0 || minutes > maxEscalationMinutes) {
      setDialogError(copy.minutesError);
      return;
    }
    const cooldown = Number.parseInt(form.cooldown_seconds, 10);
    if (Number.isNaN(cooldown) || cooldown < 0 || cooldown > maxCooldownSeconds) {
      setDialogError(copy.cooldownError);
      return;
    }
    if (form.escalation_providers.length > 0 && minutes <= 0) {
      setDialogError(copy.escalationWithoutMinutesError);
      return;
    }

    setBusy(true);
    setDialogError(null);
    try {
      await saveNotificationChannel(form.source, {
        rule_id: ruleID,
        enabled: form.enabled,
        providers: form.providers,
        escalation_providers: form.escalation_providers,
        escalation_minutes: minutes,
        cooldown_seconds: cooldown,
      });
      setDialogOpen(false);
      setEditing(null);
      setForm(emptyForm);
      await reload();
    } catch (cause) {
      setDialogError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.saveError);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(route: NotificationChannelRoute) {
    if (!window.confirm(copy.confirmDelete(copy.sourceLabel(route.source)))) {
      return;
    }
    setBusy(true);
    setPageError(null);
    try {
      await deleteNotificationChannel(route.source, route.rule_id);
      await reload();
    } catch (cause) {
      setPageError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.deleteError);
    } finally {
      setBusy(false);
    }
  }

  if (loading && !inventory) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  const routes = inventory?.routes ?? [];

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Waypoints className="h-4 w-4" />
              {copy.subtitle}
            </div>
            <CardTitle className="mt-2 text-3xl">{copy.title}</CardTitle>
            <CardDescription className="mt-2">{copy.description}</CardDescription>
          </div>
          <Button type="button" className="w-full sm:w-auto" onClick={openCreateDialog}>{copy.addRule}</Button>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground">
            {copy.legacyHint}{" "}
            <Link to="/admin/settings/notification" className="text-primary underline-offset-4 hover:underline">{copy.channelsLink}</Link>
          </div>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {pageError ? <AlertBanner variant="error">{pageError}</AlertBanner> : null}

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <CardTitle className="text-xl">{copy.title}</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveDataView
            breakpoint="md"
            mobile={(
              <div className="grid gap-3">
                {routes.map((route) => (
                  <div key={route.id} className="rounded-2xl border border-border/60 bg-background/70 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {/* review-2026-11-30 P3: display route.rule_id on mobile cards as well as desktop table */}
                        <div className="text-sm font-semibold text-foreground">{copy.sourceLabel(route.source)}{route.rule_id ? ` · #${route.rule_id}` : ""}</div>
                        <div className="mt-1 text-xs text-muted-foreground">{route.providers.map((name, index) => `${index + 1}. ${name}`).join(" → ") || "—"}</div>
                        {route.escalation_providers.length > 0 ? (
                          <div className="mt-1 text-xs text-muted-foreground">
                            {copy.colEscalation}: {route.escalation_providers.join(", ")} ({route.escalation_minutes}m)
                          </div>
                        ) : null}
                      </div>
                      <Badge variant={route.enabled ? "default" : "outline"}>{route.enabled ? copy.enabled : copy.disabled}</Badge>
                    </div>
                    <div className="mt-4 grid gap-2">
                      <Button variant="outline" size="sm" className="w-full" type="button" onClick={() => openEditDialog(route)}>{copy.edit}</Button>
                      <Button variant="outline" size="sm" className="w-full" type="button" disabled={busy} onClick={() => void handleDelete(route)}>{copy.delete}</Button>
                    </div>
                  </div>
                ))}
                {routes.length === 0 ? <EmptyState>{copy.noRules}</EmptyState> : null}
              </div>
            )}
            desktop={(
              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="min-w-[900px] w-full border-collapse text-sm">
                  <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">{copy.colSource}</th>
                      <th className="px-4 py-3">{copy.colProviders}</th>
                      <th className="px-4 py-3">{copy.colEscalation}</th>
                      <th className="px-4 py-3">{copy.colMinutes}</th>
                      <th className="px-4 py-3">{copy.colCooldown}</th>
                      <th className="px-4 py-3">{copy.colStatus}</th>
                      <th className="px-4 py-3">{copy.colActions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {routes.map((route) => (
                      <tr key={route.id} className="border-t border-border/40">
                        <td className="px-4 py-3 font-medium text-foreground">{copy.sourceLabel(route.source)}{route.rule_id ? ` · #${route.rule_id}` : ""}</td>
                        <td className="px-4 py-3">{route.providers.map((name, index) => `${index + 1}. ${name}`).join(" → ") || "—"}</td>
                        <td className="px-4 py-3">{route.escalation_providers.join(", ") || "—"}</td>
                        <td className="px-4 py-3">{route.escalation_minutes}</td>
                        <td className="px-4 py-3">{route.cooldown_seconds}</td>
                        <td className="px-4 py-3">
                          <Badge variant={route.enabled ? "default" : "outline"}>{route.enabled ? copy.enabled : copy.disabled}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" type="button" onClick={() => openEditDialog(route)}>{copy.edit}</Button>
                            <Button variant="outline" size="sm" type="button" disabled={busy} onClick={() => void handleDelete(route)}>{copy.delete}</Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {routes.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-sm text-muted-foreground">{copy.noRules}</td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          />
        </CardContent>
      </Card>

      <ResponsiveDialog open={dialogOpen} onClose={closeDialog} className="sm:max-w-3xl">
        <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="text-xl">{editing ? copy.editDialogTitle : copy.createDialogTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.dialogDesc}</CardDescription>
          </div>
          <Button variant="ghost" size="sm" type="button" className="w-full sm:w-auto" onClick={closeDialog}>{copy.close}</Button>
        </CardHeader>
        <CardContent className="grid max-h-[calc(92vh-7rem)] gap-6 overflow-y-auto">
          {dialogError ? <AlertBanner variant="error">{dialogError}</AlertBanner> : null}
          <div className="grid gap-4 md:grid-cols-2">
            <Field label={copy.fieldSource} help={editing ? undefined : copy.fieldSourceDesc}>
              <select
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={form.source}
                disabled={editing !== null}
                onChange={(event) => {
                  const nextSource = event.target.value as NotificationChannelSource | string;
                  // review-2026-11-30 P3: clear ruleID when switching source outside ruleOverrideSources.
                  setForm((current) => ({
                    ...current,
                    source: nextSource,
                    ruleID: ruleOverrideSources.has(nextSource) ? current.ruleID : "",
                  }));
                }}
              >
                <option value="">—</option>
                {availableSources(inventory, editing).map((source) => (
                  <option key={source} value={source}>{copy.sourceLabel(source)}</option>
                ))}
              </select>
            </Field>
            {ruleOverrideSources.has(form.source) ? (
              <Field label={copy.fieldRuleID} help={copy.fieldRuleIDDesc}>
                <input
                  className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  inputMode="numeric"
                  placeholder="7"
                  value={form.ruleID}
                  disabled={editing !== null}
                  onChange={(event) => setForm((current) => ({ ...current, ruleID: event.target.value }))}
                />
              </Field>
            ) : null}
            <Field label={copy.fieldMinutes}>
              <input
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                type="number"
                min="0"
                max={maxEscalationMinutes}
                value={form.escalation_minutes}
                onChange={(event) => setForm((current) => ({ ...current, escalation_minutes: event.target.value }))}
              />
            </Field>
            <Field label={copy.fieldCooldown}>
              <input
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                type="number"
                min="0"
                max={maxCooldownSeconds}
                value={form.cooldown_seconds}
                onChange={(event) => setForm((current) => ({ ...current, cooldown_seconds: event.target.value }))}
              />
            </Field>
          </div>

          <ToggleRow checked={form.enabled} label={copy.fieldEnabled} onChange={(checked) => setForm((current) => ({ ...current, enabled: checked }))} />

          <div className="grid gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Route className="h-4 w-4" />
                {copy.fieldProviders}
              </div>
              <div className="mt-1 text-sm text-muted-foreground">{copy.fieldProvidersDesc}</div>
            </div>
            <ProviderOrderEditor
              available={providerNames}
              selected={form.providers}
              onSelect={(next) => setForm((current) => ({ ...current, providers: next }))}
              selectedTitle={copy.selectedTitle}
              availableTitle={copy.availableTitle}
              moveUpLabel={copy.moveUp}
              moveDownLabel={copy.moveDown}
              emptyLabel={copy.emptyProviders}
            />
          </div>

          <div className="grid gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">{copy.fieldEscalation}</div>
              <div className="mt-1 text-sm text-muted-foreground">{copy.fieldEscalationDesc}</div>
            </div>
            <ProviderOrderEditor
              available={providerNames}
              selected={form.escalation_providers}
              onSelect={(next) => setForm((current) => ({ ...current, escalation_providers: next }))}
              selectedTitle={copy.selectedTitle}
              availableTitle={copy.availableTitle}
              moveUpLabel={copy.moveUp}
              moveDownLabel={copy.moveDown}
              emptyLabel={copy.emptyProviders}
            />
          </div>

          <div className="grid gap-2 sm:flex sm:justify-end">
            <Button variant="outline" type="button" onClick={closeDialog}>{copy.cancel}</Button>
            <Button type="button" disabled={busy} onClick={() => void handleSubmit()}>{busy ? copy.saving : copy.save}</Button>
          </div>
        </CardContent>
      </ResponsiveDialog>
    </div>
  );
}
