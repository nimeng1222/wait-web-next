import { useMemo, useState } from "react";
import { CreditCard, Pencil, Plus, Trash2 } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { useLang } from "@/shared/i18n/LangProvider";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { useSubscriptions } from "../hooks/useSubscriptions";
import { emptySubscriptionForm, type CurrencyStat, type Subscription, type SubscriptionFormData } from "../types";
import { formatBillingCycle, formatDate, getRenewalStatus } from "../utils";

function StatCard({ title, value, subtitle }: { title: string; value: string; subtitle?: string }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{title}</div>
      <div className="mt-2 text-2xl font-semibold text-foreground">{value}</div>
      {subtitle ? <div className="mt-1 text-xs text-muted-foreground">{subtitle}</div> : null}
    </div>
  );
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

          {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}

          <div className="grid gap-2 sm:flex sm:justify-end">
            <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>{copy.btnCancel}</Button>
            <Button type="button" onClick={onSubmit} disabled={submitting}>{submitting ? copy.saving : editing ? copy.btnSave : copy.btnCreate}</Button>
          </div>
        </CardContent>
    </ResponsiveDialog>
  );
}

export function SubscriptionAdminPage() {
  const { lang } = useLang();
  const copy = useMemo(() => (
    lang === "zh"
      ? {
        pageTitle: "订阅续费管理",
        pageDesc: "保留订阅功能语义与真实 CRUD，只统一到新的 dashboard 视觉语言。",
        loadingDesc: "正在加载订阅管理数据。",
        addBtn: "新增订阅",
        sectionLabel: "Subscription",
        tableSectionLabel: "Subscription Table",
        tableTitle: "订阅列表",
        tableDesc: "支持编辑、删除、自动续费开关与到期状态展示。",
        expiredAlert: (n: number) => `${n} 个订阅已过期`,
        expiringAlert: (n: number) => `${n} 个订阅将在 7 天内续费`,
        totalSubs: "总订阅数",
        expiringSoon: "即将续费",
        expired: "已过期",
        monthlyCost: (c: string) => `${c} 月成本`,
        yearlyCost: (c: string) => `年成本 ${c}`,
        thName: "订阅名称",
        thPlan: "套餐名称",
        thPrice: "续费价格",
        thCycle: "计费周期",
        thAutoRenew: "自动续费",
        thNextRenewal: "下次续费",
        thStatus: "状态",
        thActions: "操作",
        emptyDash: "—",
        on: "开启",
        off: "关闭",
        edit: "编辑",
        delete: "删除",
        emptyTable: "暂无订阅数据",
        dialogEditTitle: "编辑订阅",
        dialogCreateTitle: "新增订阅",
        dialogDesc: "保留当前订阅管理语义，接入真实 CRUD。",
        dialogClose: "关闭",
        fieldSubName: "订阅名称",
        fieldPlanName: "套餐名称",
        fieldPrice: "续费价格",
        fieldCurrency: "币种",
        fieldCycle: "计费周期（天）",
        fieldNextRenewal: "下次续费",
        autoRenewLabel: "自动续费",
        autoRenewDesc: "到期后自动按计费周期顺延下一次续费时间",
        btnCancel: "取消",
        btnSave: "保存修改",
        btnCreate: "创建订阅",
        saving: "保存中...",
        errEmptyName: "订阅名称不能为空",
        errInvalidPrice: "续费价格必须是有效的非负数字",
        errInvalidCycle: "计费周期必须是有效数字",
        errSaveFailed: "保存失败",
        confirmDelete: (name: string) => `确定要删除订阅 "${name}" 吗？此操作不可撤销。`,
        statusExpired: "已过期",
        statusExpiring: "即将续费",
        statusNormal: "正常",
      }
      : {
        pageTitle: "Subscription Management",
        pageDesc: "Retains subscription CRUD semantics with unified dashboard design language.",
        loadingDesc: "Loading subscription management data.",
        addBtn: "Add Subscription",
        sectionLabel: "Subscription",
        tableSectionLabel: "Subscription Table",
        tableTitle: "Subscriptions",
        tableDesc: "Edit, delete, auto-renewal toggle, and expiry status.",
        expiredAlert: (n: number) => `${n} subscription(s) expired`,
        expiringAlert: (n: number) => `${n} subscription(s) expiring within 7 days`,
        totalSubs: "Total",
        expiringSoon: "Expiring Soon",
        expired: "Expired",
        monthlyCost: (c: string) => `${c} Monthly`,
        yearlyCost: (c: string) => `Yearly ${c}`,
        thName: "Name",
        thPlan: "Plan",
        thPrice: "Price",
        thCycle: "Billing Cycle",
        thAutoRenew: "Auto Renew",
        thNextRenewal: "Next Renewal",
        thStatus: "Status",
        thActions: "Actions",
        emptyDash: "—",
        on: "On",
        off: "Off",
        edit: "Edit",
        delete: "Delete",
        emptyTable: "No subscriptions yet",
        dialogEditTitle: "Edit Subscription",
        dialogCreateTitle: "Add Subscription",
        dialogDesc: "Manage subscription with full CRUD support.",
        dialogClose: "Close",
        fieldSubName: "Subscription Name",
        fieldPlanName: "Plan Name",
        fieldPrice: "Renewal Price",
        fieldCurrency: "Currency",
        fieldCycle: "Billing Cycle (days)",
        fieldNextRenewal: "Next Renewal",
        autoRenewLabel: "Auto Renewal",
        autoRenewDesc: "Automatically extend the next renewal by the billing cycle upon expiry",
        btnCancel: "Cancel",
        btnSave: "Save Changes",
        btnCreate: "Create Subscription",
        saving: "Saving...",
        errEmptyName: "Subscription name is required",
        errInvalidPrice: "Renewal price must be a valid non-negative number",
        errInvalidCycle: "Billing cycle must be a valid number",
        errSaveFailed: "Save failed",
        confirmDelete: (name: string) => `Are you sure you want to delete "${name}"? This cannot be undone.`,
        statusExpired: "Expired",
        statusExpiring: "Expiring Soon",
        statusNormal: "Active",
      }
  ), [lang]);
  const { subscriptions, stats, loading, error, create, update, remove } = useSubscriptions();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [form, setForm] = useState<SubscriptionFormData>(emptySubscriptionForm);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const currencyStats = useMemo(
    () => (Array.isArray(stats?.currency_stats) ? stats.currency_stats : []),
    [stats?.currency_stats],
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
      next_renewal_at: subscription.next_renewal_at ? subscription.next_renewal_at.slice(0, 16) : "",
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
    try {
      await update(subscription.id, { auto_renewal: checked });
    } catch {
      // keep page-level error handling simple for now
    }
  }

  async function handleDelete(subscription: Subscription) {
    if (!window.confirm(copy.confirmDelete(subscription.subscription_name))) {
      return;
    }

    try {
      await remove(subscription.id);
    } catch {
      // keep page-level error handling simple for now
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
              {expiredCount > 0 ? <div className="rounded-2xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-600 dark:text-red-400">{copy.expiredAlert(expiredCount)}</div> : null}
              {expiringCount > 0 ? <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-600 dark:text-amber-400">{copy.expiringAlert(expiringCount)}</div> : null}
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {summaryCards.map((card) => (
              <StatCard key={`${card.title}-${card.value}`} title={card.title} value={card.value} subtitle={card.subtitle} />
            ))}
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}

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
                        <span>{copy.thCycle}: {formatBillingCycle(subscription.billing_cycle)}</span>
                        <span>{copy.thNextRenewal}: {formatDate(subscription.next_renewal_at)}</span>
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
                  <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{copy.emptyTable}</div>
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
                          <td className="px-4 py-3">{formatBillingCycle(subscription.billing_cycle)}</td>
                          <td className="px-4 py-3">
                            <label className="flex items-center gap-2 text-sm">
                              <input type="checkbox" checked={!!subscription.auto_renewal} onChange={(event) => void handleAutoRenewalChange(subscription, event.target.checked)} className="h-4 w-4" />
                              <span>{subscription.auto_renewal ? copy.on : copy.off}</span>
                            </label>
                          </td>
                          <td className="px-4 py-3">{formatDate(subscription.next_renewal_at)}</td>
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
