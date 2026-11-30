import { memo, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { AlertTriangle, CalendarClock, Coins, X } from "lucide-react";

import { getRatesWithCache, toCNY, type RateMap } from "@/shared/utils/fxRate";
import { useAppState } from "@/app/providers/AppStateProvider";
import { cn } from "@/shared/utils/cn";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLang } from "@/shared/i18n/LangProvider";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { StatCard } from "@/shared/ui/StatCard";
import type { NodeBasicInfo } from "@/domains/home/types";
import { fetchSubscriptions, fetchSubscriptionStats } from "../api";
import type { CurrencyStat, Subscription, SubscriptionStats } from "../types";
import { formatBillingCycle, formatDate, getRenewalStatus } from "../utils";
import { useLatestRequest } from "@/shared/hooks/useLatestRequest";

type CostItem = {
  id: string;
  name: string;
  planName: string;
  price: number;
  billingCycle: number;
  currency: string;
  nextRenewalAt: string;
  source: "subscription" | "vps";
};

type RenewalAlertsProps = {
  nodes: NodeBasicInfo[];
};

function getDaysUntil(dateStr: string): number {
  if (!dateStr) return 999;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return 999;
  return Math.ceil((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function getMonthlyCost(price: number, billingCycle: number) {
  if (!Number.isFinite(price) || price <= 0) return 0;
  if (billingCycle === -1 || !Number.isFinite(billingCycle) || billingCycle <= 0) return 0;
  return (price / billingCycle) * 30;
}

function getYearlyCost(price: number, billingCycle: number) {
  if (!Number.isFinite(price) || price <= 0) return 0;
  if (billingCycle === -1 || !Number.isFinite(billingCycle) || billingCycle <= 0) return 0;
  return (price / billingCycle) * 365;
}

function collectCurrencyStats(items: CostItem[]): CurrencyStat[] {
  const grouped = new Map<string, CurrencyStat>();

  items.forEach((item) => {
    const currency = item.currency || "¥";
    const existing = grouped.get(currency);
    const monthlyCost = getMonthlyCost(item.price, item.billingCycle);
    const yearlyCost = getYearlyCost(item.price, item.billingCycle);

    if (existing) {
      existing.total_price += item.price;
      existing.monthly_cost += monthlyCost;
      existing.yearly_cost += yearlyCost;
      existing.count += 1;
      return;
    }

    grouped.set(currency, {
      currency,
      total_price: item.price,
      monthly_cost: monthlyCost,
      yearly_cost: yearlyCost,
      count: 1,
    });
  });

  return Array.from(grouped.values());
}

function mergeCurrencyStats(...groups: CurrencyStat[][]): CurrencyStat[] {
  const merged = new Map<string, CurrencyStat>();

  groups.flat().forEach((stat) => {
    const currency = stat.currency || "¥";
    const existing = merged.get(currency);

    if (existing) {
      existing.total_price += stat.total_price;
      existing.monthly_cost += stat.monthly_cost;
      existing.yearly_cost += stat.yearly_cost;
      existing.count += stat.count;
      return;
    }

    merged.set(currency, { ...stat, currency });
  });

  return Array.from(merged.values());
}

function formatCNY(value: number | null, digits = 0): string {
  if (value === null) return "--";
  return new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value);
}

function RenewalTone({ status, t }: { status: ReturnType<typeof getRenewalStatus>; t: (key: string) => string }) {
  if (status === "expired") return <Badge className="bg-red-500/10 text-red-600 dark:text-red-400">{t("renewalAlerts.expired")}</Badge>;
  if (status === "expiring") return <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400">{t("renewalAlerts.expiring")}</Badge>;
  return <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">{t("renewalAlerts.active")}</Badge>;
}

function RenewalList({ title, items, onClose }: { title: string; items: Subscription[]; onClose: () => void }) {
  const { t } = useLang();
  if (items.length === 0) return null;

  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-xl">{title}</CardTitle>
            <CardDescription>{`${items.length} ${t("renewalAlerts.items")}`}</CardDescription>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={t("renewalAlerts.close")}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <ResponsiveDataView
          breakpoint="md"
          mobile={(
            <div className="grid gap-3">
              {items.map((item) => {
                const status = getRenewalStatus(item.next_renewal_at);
                return (
                  <div key={item.id} className="rounded-2xl border border-border/60 bg-background/70 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-foreground">{item.subscription_name}</div>
                        <div className="mt-1 text-xs text-muted-foreground">{item.plan_name || "—"}</div>
                      </div>
                      <RenewalTone status={status} t={t} />
                    </div>
                    <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
                      <span>{t("renewalAlerts.price")}: {`${item.currency || "$"}${item.price.toFixed(2)} / ${formatBillingCycle(item.billing_cycle, t)}`}</span>
                      <span>{t("renewalAlerts.nextRenewal")}: {formatDate(item.next_renewal_at, t)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          desktop={(
            <div className="overflow-x-auto rounded-2xl border border-border/60">
              <table className="min-w-[760px] w-full border-collapse text-sm">
                <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">{t("renewalAlerts.thName")}</th>
                    <th className="px-4 py-3">{t("renewalAlerts.thPlan")}</th>
                    <th className="px-4 py-3">{t("renewalAlerts.price")}</th>
                    <th className="px-4 py-3">{t("renewalAlerts.nextRenewal")}</th>
                    <th className="px-4 py-3">{t("renewalAlerts.thStatus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const status = getRenewalStatus(item.next_renewal_at);
                    return (
                      <tr key={item.id} className="border-t border-border/40">
                        <td className="px-4 py-3 font-medium text-foreground">{item.subscription_name}</td>
                        <td className="px-4 py-3">{item.plan_name || "—"}</td>
                        <td className="px-4 py-3">{`${item.currency || "$"}${item.price.toFixed(2)} / ${formatBillingCycle(item.billing_cycle, t)}`}</td>
                        <td className="px-4 py-3">{formatDate(item.next_renewal_at, t)}</td>
                        <td className="px-4 py-3"><RenewalTone status={status} t={t} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        />
      </CardContent>
    </Card>
  );
}

export const RenewalAlerts = memo(function RenewalAlerts({ nodes }: RenewalAlertsProps) {
  const { t } = useLang();
  const { session, publicInfo } = useAppState();
  const allowExternalRates = publicInfo?.allow_external_exchange_rates === true;
  const loggedIn = session.logged_in;
  const [stats, setStats] = useState<SubscriptionStats | null>(null);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [rates, setRates] = useState<RateMap>({ CNY: 1 });
  const [openPanel, setOpenPanel] = useState<"expired" | "expiring" | "cost" | null>(null);
  const { run: runSummaryRequest, cancel: cancelSummaryRequest } = useLatestRequest();

  const copy = {
    title: t("renewalAlerts.title"),
    noData: t("renewalAlerts.noData"),
    expired: t("renewalAlerts.expiredLabel"),
    expiring: t("renewalAlerts.expiringLabel"),
    monthlyCost: t("renewalAlerts.monthlyCost"),
    yearlyCost: t("renewalAlerts.yearlyCost"),
    expiredPanel: t("renewalAlerts.expiredPanel"),
    expiringPanel: t("renewalAlerts.expiringPanel"),
    costPanel: t("renewalAlerts.costPanel"),
    costDesc: t("renewalAlerts.costDesc"),
    goToSubscription: t("renewalAlerts.goToSubscription"),
    close: t("renewalAlerts.close"),
    type: t("renewalAlerts.type"),
    name: t("renewalAlerts.name"),
    planGroup: t("renewalAlerts.planGroup"),
    originalPrice: t("renewalAlerts.originalPrice"),
    monthlyCNY: t("renewalAlerts.monthlyCNY"),
    cycle: t("renewalAlerts.cycle"),
    nextRenewal: t("renewalAlerts.nextRenewal"),
    vps: t("renewalAlerts.vps"),
    subscription: t("renewalAlerts.subscription"),
    items: t("renewalAlerts.items"),
    days: t("renewalAlerts.days"),
    loginRequired: t("renewalAlerts.loginRequired"),
  };

  useEffect(() => {
    // 订阅接口在 /api/admin/* 下，未登录直接跳过：
    // 避免 401 触发 wait:unauthorized 全局事件，也避免明细里只有 VPS 价格。
    if (!loggedIn) {
      return deferEffectTask(() => {
        setStats(null);
        setSubscriptions([]);
        // review-2026-11-30 N25: reset rates back to CNY-only default when external rates turn off
        // (matching HomeNodeGrid.tsx).
        if (!allowExternalRates) {
          setRates({ CNY: 1 });
          return cancelSummaryRequest;
        }
        void runSummaryRequest(() => getRatesWithCache(allowExternalRates)).then((result) => {
          if (result.status === "success") setRates(result.data?.rates ?? { CNY: 1 });
        });
        return cancelSummaryRequest;
      });
    }

    if (!allowExternalRates) {
      return deferEffectTask(() => {
        setRates({ CNY: 1 });
        void runSummaryRequest((signal) => Promise.allSettled([
          fetchSubscriptionStats(signal),
          fetchSubscriptions(signal),
        ])).then((requestResult) => {
          if (requestResult.status !== "success") return;
          const [statsResult, listResult] = requestResult.data;
          if (statsResult.status === "fulfilled") {
            setStats(statsResult.value);
          }
          if (listResult.status === "fulfilled") {
            setSubscriptions(listResult.value);
          }
        });
        return cancelSummaryRequest;
      });
    }

    void runSummaryRequest((signal) => Promise.allSettled([
      fetchSubscriptionStats(signal),
      fetchSubscriptions(signal),
      getRatesWithCache(allowExternalRates),
    ])).then((requestResult) => {
      if (requestResult.status !== "success") return;
      const results = requestResult.data;

      const statsResult = results[0];
      const listResult = results[1];
      const ratesResult = results[2];

      if (statsResult.status === "fulfilled") {
        setStats(statsResult.value);
      }

      if (listResult.status === "fulfilled") {
        setSubscriptions(listResult.value);
      }

      if (ratesResult.status === "fulfilled") {
        setRates(ratesResult.value?.rates ?? { CNY: 1 });
      }
    });

    return cancelSummaryRequest;
  }, [allowExternalRates, cancelSummaryRequest, loggedIn, runSummaryRequest]);

  const expiredItems = Array.isArray(stats?.expired) ? stats.expired : [];
  const expiringSoonItems = Array.isArray(stats?.expiring_soon) ? stats.expiring_soon : [];
  const subscriptionCurrencyStats = useMemo(() => (
    Array.isArray(stats?.currency_stats) ? stats.currency_stats : []
  ), [stats]);
  const expiredCount = Math.max(Number(stats?.expired_count ?? 0), expiredItems.length);
  const expiringCount = Math.max(Number(stats?.expiring_count ?? 0), expiringSoonItems.length);

  const nodeCostItems = useMemo<CostItem[]>(() => (
    nodes
      .filter((node) => Number.isFinite(node.price) && node.price > 0)
      .map((node) => ({
        id: `vps-${node.uuid}`,
        name: node.name,
        planName: node.group || node.region || "",
        price: node.price,
        billingCycle: node.billing_cycle,
        currency: node.currency || "¥",
        nextRenewalAt: node.expired_at,
        source: "vps",
      }))
  ), [nodes]);

  const subscriptionCostItems = useMemo<CostItem[]>(() => (
    subscriptions.map((subscription) => ({
      id: `subscription-${subscription.id}`,
      name: subscription.subscription_name,
      planName: subscription.plan_name,
      price: subscription.price,
      billingCycle: subscription.billing_cycle,
      currency: subscription.currency,
      nextRenewalAt: subscription.next_renewal_at,
      source: "subscription",
    }))
  ), [subscriptions]);

  const mergedCurrencyStats = useMemo(() => {
    return mergeCurrencyStats(subscriptionCurrencyStats, collectCurrencyStats(nodeCostItems));
  }, [nodeCostItems, subscriptionCurrencyStats]);

  const totalMonthlyCNY = useMemo(() => {
    return mergedCurrencyStats.reduce<number | null>((sum, stat) => {
      const amount = toCNY(stat.monthly_cost, stat.currency, rates);
      return sum === null || amount === null ? null : sum + amount;
    }, 0);
  }, [mergedCurrencyStats, rates]);

  const costItems = useMemo(() => {
    return [...subscriptionCostItems, ...nodeCostItems].sort((a, b) => {
      const daysDiff = getDaysUntil(a.nextRenewalAt) - getDaysUntil(b.nextRenewalAt);
      if (daysDiff !== 0) return daysDiff;
      return a.name.localeCompare(b.name, "zh-CN");
    });
  }, [nodeCostItems, subscriptionCostItems]);

  const hasCostSummary = mergedCurrencyStats.length > 0 || costItems.length > 0;
  const hasAnyContent = expiredCount > 0 || expiringCount > 0 || hasCostSummary;
  const summaryValue = hasCostSummary && totalMonthlyCNY !== null ? `¥${formatCNY(totalMonthlyCNY)}` : "--";

  return (
    <div className="grid gap-3">
      {hasCostSummary && totalMonthlyCNY === null ? <p className="text-xs text-muted-foreground">{t("renewalAlerts.ratesUnavailable")}</p> : null}
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold tracking-tight text-foreground">{copy.title}</span>
        {!hasAnyContent ? <span className="text-xs text-muted-foreground">{copy.noData}</span> : null}
        {hasAnyContent && !loggedIn ? <span className="text-xs text-muted-foreground">{copy.loginRequired}</span> : null}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <button className="text-left" type="button" onClick={() => expiredCount > 0 && setOpenPanel(openPanel === "expired" ? null : "expired")} disabled={expiredCount === 0}>
          <Card className={cn("shadow-sm transition-colors", expiredCount > 0 ? "border-red-500/20 bg-red-500/5 cursor-pointer" : "border-border/60 bg-card/50 opacity-60 cursor-default")}>
            <CardContent className="flex flex-col justify-center gap-0.5 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:p-3">
              <div className="flex items-center gap-1 sm:gap-2">
                <AlertTriangle className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4", expiredCount > 0 ? "text-red-500" : "text-muted-foreground")} />
                <span className={cn("whitespace-nowrap text-[10px] font-medium sm:text-xs", expiredCount > 0 ? "text-red-500" : "text-muted-foreground")}>{copy.expired}</span>
              </div>
              <span className="text-sm font-bold text-foreground sm:text-lg">{expiredCount}</span>
            </CardContent>
          </Card>
        </button>

        <button className="text-left" type="button" onClick={() => expiringCount > 0 && setOpenPanel(openPanel === "expiring" ? null : "expiring")} disabled={expiringCount === 0}>
          <Card className={cn("shadow-sm transition-colors", expiringCount > 0 ? "border-amber-500/20 bg-amber-500/5 cursor-pointer" : "border-border/60 bg-card/50 opacity-60 cursor-default")}>
            <CardContent className="flex flex-col justify-center gap-0.5 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:p-3">
              <div className="flex items-center gap-1 sm:gap-2">
                <CalendarClock className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4", expiringCount > 0 ? "text-amber-500" : "text-muted-foreground")} />
                <span className={cn("whitespace-nowrap text-[10px] font-medium sm:text-xs", expiringCount > 0 ? "text-amber-500" : "text-muted-foreground")}>{copy.expiring}</span>
              </div>
              <span className="text-sm font-bold text-foreground sm:text-lg">{expiringCount}</span>
            </CardContent>
          </Card>
        </button>

        <button className="text-left" type="button" onClick={() => hasCostSummary && loggedIn && setOpenPanel(openPanel === "cost" ? null : "cost")} disabled={!hasCostSummary || !loggedIn}>
          <Card className={cn("shadow-sm transition-colors", hasCostSummary && loggedIn ? "border-border/60 bg-card/70 backdrop-blur cursor-pointer" : "border-border/60 bg-card/50 opacity-60 cursor-default")}>
            <CardContent className="flex flex-col justify-center gap-0.5 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:p-3">
              <div className="flex items-center gap-1 sm:gap-2">
                <Coins className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4", hasCostSummary ? "text-primary" : "text-muted-foreground")} />
                <span className={cn("whitespace-nowrap text-[10px] font-medium sm:text-xs", hasCostSummary ? "text-primary" : "text-muted-foreground")}>{copy.monthlyCost}</span>
              </div>
              <span className="text-sm font-bold text-foreground sm:text-lg">{summaryValue}</span>
            </CardContent>
          </Card>
        </button>
      </div>

      {openPanel === "expired" ? <RenewalList title={copy.expiredPanel} items={expiredItems} onClose={() => setOpenPanel(null)} /> : null}
      {openPanel === "expiring" ? <RenewalList title={copy.expiringPanel} items={expiringSoonItems} onClose={() => setOpenPanel(null)} /> : null}

      {openPanel === "cost" ? (
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="text-xl">{copy.costPanel}</CardTitle>
                <CardDescription>{copy.costDesc}</CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setOpenPanel(null)} aria-label={copy.close}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <Button asChild variant="outline" size="sm" className="mt-3 w-full sm:w-auto">
              <Link to="/admin/subscription">{copy.goToSubscription}</Link>
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mergedCurrencyStats.map((stat) => {
                const monthlyCNY = toCNY(stat.monthly_cost, stat.currency, rates);
                const yearlyCNY = toCNY(stat.yearly_cost, stat.currency, rates);
                return (
                  <StatCard label={stat.currency} key={stat.currency} valueClassName="text-sm">
                    <div className="text-muted-foreground">{stat.count}{copy.items}</div>
                    <div className="mt-2 font-medium text-foreground">{copy.monthlyCost} ¥{formatCNY(monthlyCNY, 2)}</div>
                    <div className="mt-1 text-xs font-normal text-muted-foreground">{copy.yearlyCost} ¥{formatCNY(yearlyCNY, 2)}</div>
                  </StatCard>
                );
              })}
            </div>
            <ResponsiveDataView
              breakpoint="md"
              mobile={(
                <div className="grid gap-3">
                  {costItems.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-border/60 bg-background/70 px-4 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-foreground">{item.name || "—"}</div>
                          <div className="mt-1 text-xs text-muted-foreground">{item.planName || "—"}</div>
                        </div>
                        <Badge variant="outline">{item.source === "vps" ? copy.vps : copy.subscription}</Badge>
                      </div>
                      <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
                        <span>{copy.originalPrice}: {`${item.currency}${item.price.toFixed(2)}`}</span>
                        <span>{copy.monthlyCNY}: ¥{formatCNY(toCNY(getMonthlyCost(item.price, item.billingCycle), item.currency, rates), 2)}</span>
                        <span>{copy.cycle}: {formatBillingCycle(item.billingCycle, t)}</span>
                        <span>{copy.nextRenewal}: {item.nextRenewalAt ? `${formatDate(item.nextRenewalAt, t)} (${getDaysUntil(item.nextRenewalAt)}${copy.days})` : "—"}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              desktop={(
                <div className="overflow-x-auto rounded-2xl border border-border/60">
                  <table className="min-w-[900px] w-full border-collapse text-sm">
                    <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">{copy.type}</th>
                        <th className="px-4 py-3">{copy.name}</th>
                        <th className="px-4 py-3">{copy.planGroup}</th>
                        <th className="px-4 py-3">{copy.originalPrice}</th>
                        <th className="px-4 py-3">{copy.monthlyCNY}</th>
                        <th className="px-4 py-3">{copy.cycle}</th>
                        <th className="px-4 py-3">{copy.nextRenewal}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {costItems.map((item) => (
                        <tr key={item.id} className="border-t border-border/40">
                          <td className="px-4 py-3">{item.source === "vps" ? copy.vps : copy.subscription}</td>
                          <td className="px-4 py-3 font-medium text-foreground">{item.name || "—"}</td>
                          <td className="px-4 py-3">{item.planName || "—"}</td>
                          <td className="px-4 py-3">{`${item.currency}${item.price.toFixed(2)}`}</td>
                          <td className="px-4 py-3">¥{formatCNY(toCNY(getMonthlyCost(item.price, item.billingCycle), item.currency, rates), 2)}</td>
                          <td className="px-4 py-3">{formatBillingCycle(item.billingCycle, t)}</td>
                          <td className="px-4 py-3">{item.nextRenewalAt ? `${formatDate(item.nextRenewalAt, t)} (${getDaysUntil(item.nextRenewalAt)}${copy.days})` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
});
