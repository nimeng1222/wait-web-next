import { useMemo, useState } from "react";
import { CreditCard, Pencil, Plus, Trash2 } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { StatCard } from "@/shared/ui/StatCard";
import { useSubscriptions } from "../hooks/useSubscriptions";
import { emptySubscriptionForm, type CurrencyStat, type Subscription, type SubscriptionFormData } from "../types";
import { formatBillingCycle, formatDate, getRenewalStatus } from "../utils";

// review-2026-11-30 P2-22: convert UTC ISO timestamps to local wall-clock string for datetime-local inputs
// (matching localDateValue in MonitoringPage.tsx) so edits never shift by timezone offset.
function localDateValue(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function RenewalBadge({ status, copy }: { status: ReturnType<typeof getRenewalStatus>; copy: { [key: string]: string } }) {
  if (status === "expired") return <Badge className="bg-red-500/10 text-red-600 dark:text-red-400">{copy.statusExpired}</Badge>;
  if (status === "expiring") return <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400">{copy.statusExpiring}</Badge>;
  return <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">{copy.statusNormal}</Badge>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function SubscriptionDialog({
  open,
  editing,
  form,
  setForm,
  submitting,
  error,
  onClose,
  onSubmit,
  copy,
}: {
  open: boolean;
  editing: boolean;
  form: SubscriptionFormData;
  setForm: React.Dispatch<React.SetStateAction<SubscriptionFormData>>;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: () => void;
  copy: { [key: string]: string };
}) {
  if (!open) return null;

  return (
    <ResponsiveDialog open={open} onClose={onClose} className="sm:max-w-3xl">
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="text-xl">{editing ? copy.dialogEditTitle : copy.dialogCreateTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.dialogDesc}</CardDescription>
          </div>
          <Button variant="ghost" size="sm" type="button" onClick={onClose}>{copy.dialogClose}</Button>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label={copy.fieldSubName}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={form.subscription_name} onChange={(event) => setForm((prev) => ({ ...prev, subscription_name: event.target.value }))} />
            </Field>
            <Field label={copy.fieldPlanName}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={form.plan_name} onChange={(event) => setForm((prev) => ({ ...prev, plan_name: event.target.value }))} />
            </Field>
            <Field label={copy.fieldPrice}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" inputMode="decimal" value={form.price} onChange={(event) => setForm((prev) => ({ ...prev, price: event.target.value }))} />
            </Field>
            <Field label={copy.fieldCurrency}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={form.currency} onChange={(event) => setForm((prev) => ({ ...prev, currency: event.target.value }))} />
            </Field>
            <Field label={copy.fieldCycle}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" inputMode="numeric" value={form.billing_cycle} onChange={(event) => setForm((prev) => ({ ...prev, billing_cycle: event.target.value }))} />
            </Field>
            <Field label={copy.fieldNextRenewal}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" type="datetime-local" value={form.next_renewal_at} onChange={(event) => setForm((prev) => ({ ...prev, next_renewal_at: event.target.value }))} />
            </Field>
          </div>

          <label className="flex items-center justify-between gap-4 rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-sm">
            <span>
              <strong className="text-foreground">{copy.autoRenewLabel}</strong>
              <span className="ml-2 text-muted-foreground">{copy.autoRenewDesc}</span>
            </span>
            <input type="checkbox" checked={form.auto_renewal} onChange={(event) => setForm((prev) => ({ ...prev, auto_renewal: event.target.checked }))} className="h-4 w-4" />
          </label>

          {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}

          <div className="grid gap-2 sm:flex sm:justify-end">
            <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>{copy.btnCancel}</Button>
            <Button type="button" onClick={onSubmit} disabled={submitting}>{submitting ? copy.saving : editing ? copy.btnSave : copy.btnCreate}</Button>
          </div>
        </CardContent>
    </ResponsiveDialog>
  );
}

export function SubscriptionAdminPage() {
  const { t } = useLang();
  const copy = useMemo(() => ({
    pageTitle: t("subscriptionAdmin.pageTitle"),
    pageDesc: t("subscriptionAdmin.pageDesc"),
    loadingDesc: t("subscriptionAdmin.loadingDesc"),
    addBtn: t("subscriptionAdmin.addBtn"),
    sectionLabel: t("subscriptionAdmin.sectionLabel"),
    tableSectionLabel: t("subscriptionAdmin.tableSectionLabel"),
    tableTitle: t("subscriptionAdmin.tableTitle"),
    tableDesc: t("subscriptionAdmin.tableDesc"),
    expiredAlert: (n: number) => t("subscriptionAdmin.expiredAlert").replace("{n}", String(n)),
    expiringAlert: (n: number) => t("subscriptionAdmin.expiringAlert").replace("{n}", String(n)),
    totalSubs: t("subscriptionAdmin.totalSubs"),
    expiringSoon: t("subscriptionAdmin.expiringSoon"),
    expired: t("subscriptionAdmin.expired"),
    monthlyCost: (c: string) => t("subscriptionAdmin.monthlyCost").replace("{c}", String(c)),
    yearlyCost: (c: string) => t("subscriptionAdmin.yearlyCost").replace("{c}", String(c)),
    thName: t("subscriptionAdmin.thName"),
    thPlan: t("subscriptionAdmin.thPlan"),
    thPrice: t("subscriptionAdmin.thPrice"),
    thCycle: t("subscriptionAdmin.thCycle"),
    thAutoRenew: t("subscriptionAdmin.thAutoRenew"),
    thNextRenewal: t("subscriptionAdmin.thNextRenewal"),
    thStatus: t("subscriptionAdmin.thStatus"),
    thActions: t("subscriptionAdmin.thActions"),
    emptyDash: t("subscriptionAdmin.emptyDash"),
    on: t("subscriptionAdmin.on"),
    off: t("subscriptionAdmin.off"),
    edit: t("subscriptionAdmin.edit"),
    delete: t("subscriptionAdmin.delete"),
    emptyTable: t("subscriptionAdmin.emptyTable"),
    dialogEditTitle: t("subscriptionAdmin.dialogEditTitle"),
    dialogCreateTitle: t("subscriptionAdmin.dialogCreateTitle"),
    dialogDesc: t("subscriptionAdmin.dialogDesc"),
    dialogClose: t("subscriptionAdmin.dialogClose"),
    fieldSubName: t("subscriptionAdmin.fieldSubName"),
    fieldPlanName: t("subscriptionAdmin.fieldPlanName"),
    fieldPrice: t("subscriptionAdmin.fieldPrice"),
    fieldCurrency: t("subscriptionAdmin.fieldCurrency"),
    fieldCycle: t("subscriptionAdmin.fieldCycle"),
    fieldNextRenewal: t("subscriptionAdmin.fieldNextRenewal"),
    autoRenewLabel: t("subscriptionAdmin.autoRenewLabel"),
    autoRenewDesc: t("subscriptionAdmin.autoRenewDesc"),
    btnCancel: t("subscriptionAdmin.btnCancel"),
    btnSave: t("subscriptionAdmin.btnSave"),
    btnCreate: t("subscriptionAdmin.btnCreate"),
    saving: t("subscriptionAdmin.saving"),
    errEmptyName: t("subscriptionAdmin.errEmptyName"),
    errInvalidPrice: t("subscriptionAdmin.errInvalidPrice"),
    errInvalidCycle: t("subscriptionAdmin.errInvalidCycle"),
    errSaveFailed: t("subscriptionAdmin.errSaveFailed"),
    confirmDelete: (name: string) => t("subscriptionAdmin.confirmDelete").replace("{name}", String(name)),
    statusExpired: t("subscriptionAdmin.statusExpired"),
    statusExpiring: t("subscriptionAdmin.statusExpiring"),
    statusNormal: t("subscriptionAdmin.statusNormal"),
  }), [t]);
  const { subscriptions, stats, loading, error, create, update, remove } = useSubscriptions();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [form, setForm] = useState<SubscriptionFormData>(emptySubscriptionForm);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const currencyStats = useMemo(
    () => (Array.isArray(stats?.currency_stats) ? stats.currency_stats : []),
    [stats],
  );
  const expiredCount = Math.max(Number(stats?.expired_count ?? 0), stats?.expired?.length ?? 0);
  const expiringCount = Math.max(Number(stats?.expiring_count ?? 0), stats?.expiring_soon?.length ?? 0);

  const summaryCards = useMemo<Array<{ title: string; value: string; subtitle?: string }>>(() => {
    const cards: Array<{ title: string; value: string; subtitle?: string }> = [
      { title: copy.totalSubs, value: String(stats?.total_count ?? subscriptions.length) },
      { title: copy.expiringSoon, value: String(expiringCount) },
      { title: copy.expired, value: String(expiredCount) },
    ];

    currencyStats.forEach((stat: CurrencyStat) => {
      cards.push({
        title: copy.monthlyCost(stat.currency),
        value: `${stat.currency}${stat.monthly_cost.toFixed(2)}`,
        subtitle: `${copy.yearlyCost(stat.currency)}${stat.yearly_cost.toFixed(2)}`,
      });
    });

    return cards;
  }, [copy, currencyStats, expiredCount, expiringCount, stats?.total_count, subscriptions.length]);

  function openCreate() {
    setEditing(null);
    setForm(emptySubscriptionForm);
    setSubmitError(null);
    setDialogOpen(true);
  }

  function openEdit(subscription: Subscription) {
    setEditing(subscription);
    setForm({
      subscription_name: subscription.subscription_name,
      plan_name: subscription.plan_name,
      price: String(subscription.price),
      billing_cycle: String(subscription.billing_cycle),
      currency: subscription.currency || "$",
      auto_renewal: !!subscription.auto_renewal,
      // review-2026-11-30 P2-22: format in local timezone instead of slicing UTC ISO string.
      next_renewal_at: localDateValue(subscription.next_renewal_at),
    });
    setSubmitError(null);
    setDialogOpen(true);
  }

  async function handleSubmit() {
    if (!form.subscription_name.trim()) {
      setSubmitError(copy.errEmptyName);
      return;
    }

    const price = Number(form.price);
    const billingCycle = Number.parseInt(form.billing_cycle, 10);

    if (Number.isNaN(price) || price < 0) {
      setSubmitError(copy.errInvalidPrice);
      return;
    }

    if (Number.isNaN(billingCycle)) {
      setSubmitError(copy.errInvalidCycle);
      return;
    }

    const payload = {
      subscription_name: form.subscription_name.trim(),
      plan_name: form.plan_name.trim(),
      price,
      billing_cycle: billingCycle,
      currency: form.currency || "$",
      auto_renewal: form.auto_renewal,
      next_renewal_at: form.next_renewal_at ? new Date(form.next_renewal_at).toISOString() : null,
    };

    setSubmitting(true);
    setSubmitError(null);

    try {
      if (editing) {
        await update(editing.id, payload);
      } else {
        await create(payload);
      }
      setDialogOpen(false);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errSaveFailed);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAutoRenewalChange(subscription: Subscription, checked: boolean) {
    setActionError(null);
    try {
      await update(subscription.id, { auto_renewal: checked });
    } catch (cause) {
      // review-2026-11-30 P2-22: surface toggle error via AlertBanner instead of swallowing it.
      setActionError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errSaveFailed);
    }
  }

  async function handleDelete(subscription: Subscription) {
    if (!window.confirm(copy.confirmDelete(subscription.subscription_name))) {
      return;
    }

    setActionError(null);
    try {
      await remove(subscription.id);
    } catch (cause) {
      // review-2026-11-30 P2-22: surface delete error via AlertBanner instead of swallowing it.
      setActionError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errSaveFailed);
    }
  }

  if (loading && subscriptions.length === 0) {
    return (
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <CardTitle className="text-3xl">{copy.pageTitle}</CardTitle>
          <CardDescription>{copy.loadingDesc}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{copy.sectionLabel}</div>
            <CardTitle className="mt-2 text-3xl">{copy.pageTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.pageDesc}</CardDescription>
          </div>
          <Button type="button" className="w-full sm:w-auto" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {copy.addBtn}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4">
          {(expiredCount > 0 || expiringCount > 0) ? (
            <div className="grid gap-3 md:grid-cols-2">
              {expiredCount > 0 ? <AlertBanner variant="error">{copy.expiredAlert(expiredCount)}</AlertBanner> : null}
              {expiringCount > 0 ? <AlertBanner variant="warning">{copy.expiringAlert(expiringCount)}</AlertBanner> : null}
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {summaryCards.map((card) => (
              <StatCard key={`${card.title}-${card.value}`} label={card.title}>
                {card.value}
                {card.subtitle ? <div className="mt-1 text-xs font-normal text-muted-foreground">{card.subtitle}</div> : null}
              </StatCard>
            ))}
          </div>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {actionError ? <AlertBanner variant="error">{actionError}</AlertBanner> : null}

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <CreditCard className="h-4 w-4" />
            {copy.tableSectionLabel}
          </div>
          <CardTitle className="text-xl">{copy.tableTitle}</CardTitle>
          <CardDescription>{copy.tableDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveDataView
            breakpoint="md"
            mobile={(
              <div className="grid gap-3">
                {subscriptions.map((subscription) => {
                  const status = getRenewalStatus(subscription.next_renewal_at);
                  return (
                    <div key={subscription.id} className="rounded-2xl border border-border/60 bg-background/70 px-4 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-foreground">{subscription.subscription_name}</div>
                          <div className="mt-1 text-xs text-muted-foreground">{subscription.plan_name || copy.emptyDash}</div>
                        </div>
                        <RenewalBadge status={status} copy={copy as unknown as { [key: string]: string }} />
                      </div>
                      <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
                        <span>{copy.thPrice}: {`${subscription.currency || "$"}${subscription.price.toFixed(2)}`}</span>
                        <span>{copy.thCycle}: {formatBillingCycle(subscription.billing_cycle, t)}</span>
                        <span>{copy.thNextRenewal}: {formatDate(subscription.next_renewal_at, t)}</span>
                      </div>
                      <label className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/70 px-3 py-3 text-sm">
                        <span className="font-medium text-foreground">{copy.thAutoRenew}</span>
                        <input type="checkbox" checked={!!subscription.auto_renewal} onChange={(event) => void handleAutoRenewalChange(subscription, event.target.checked)} className="h-4 w-4" />
                      </label>
                      <div className="mt-4 grid gap-2">
                        <Button variant="outline" size="sm" className="w-full" type="button" onClick={() => openEdit(subscription)}>
                          <Pencil className="h-4 w-4" />
                          {copy.edit}
                        </Button>
                        <Button variant="outline" size="sm" className="w-full" type="button" onClick={() => void handleDelete(subscription)}>
                          <Trash2 className="h-4 w-4" />
                          {copy.delete}
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {subscriptions.length === 0 ? (
                  <EmptyState>{copy.emptyTable}</EmptyState>
                ) : null}
              </div>
            )}
            desktop={(
              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="min-w-[980px] w-full border-collapse text-sm">
                  <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">{copy.thName}</th>
                      <th className="px-4 py-3">{copy.thPlan}</th>
                      <th className="px-4 py-3">{copy.thPrice}</th>
                      <th className="px-4 py-3">{copy.thCycle}</th>
                      <th className="px-4 py-3">{copy.thAutoRenew}</th>
                      <th className="px-4 py-3">{copy.thNextRenewal}</th>
                      <th className="px-4 py-3">{copy.thStatus}</th>
                      <th className="px-4 py-3">{copy.thActions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.map((subscription) => {
                      const status = getRenewalStatus(subscription.next_renewal_at);
                      return (
                        <tr key={subscription.id} className="border-t border-border/40">
                          <td className="px-4 py-3 font-medium text-foreground">{subscription.subscription_name}</td>
                          <td className="px-4 py-3">{subscription.plan_name || copy.emptyDash}</td>
                          <td className="px-4 py-3">{`${subscription.currency || "$"}${subscription.price.toFixed(2)}`}</td>
                          <td className="px-4 py-3">{formatBillingCycle(subscription.billing_cycle, t)}</td>
                          <td className="px-4 py-3">
                            <label className="flex items-center gap-2 text-sm">
                              <input type="checkbox" checked={!!subscription.auto_renewal} onChange={(event) => void handleAutoRenewalChange(subscription, event.target.checked)} className="h-4 w-4" />
                              <span>{subscription.auto_renewal ? copy.on : copy.off}</span>
                            </label>
                          </td>
                          <td className="px-4 py-3">{formatDate(subscription.next_renewal_at, t)}</td>
                          <td className="px-4 py-3"><RenewalBadge status={status} copy={copy as unknown as { [key: string]: string }} /></td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-2">
                              <Button variant="outline" size="sm" type="button" onClick={() => openEdit(subscription)}>
                                <Pencil className="h-4 w-4" />
                                {copy.edit}
                              </Button>
                              <Button variant="outline" size="sm" type="button" onClick={() => void handleDelete(subscription)}>
                                <Trash2 className="h-4 w-4" />
                                {copy.delete}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {subscriptions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-sm text-muted-foreground">{copy.emptyTable}</td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          />
        </CardContent>
      </Card>

      <SubscriptionDialog open={dialogOpen} editing={!!editing} form={form} setForm={setForm} submitting={submitting} error={submitError} onClose={() => setDialogOpen(false)} onSubmit={() => void handleSubmit()} copy={copy as unknown as { [key: string]: string }} />
    </div>
  );
}
