import * as React from "react";
import { cn } from "@/shared/utils/cn";

type StatCardProps = {
  label: string;
  children: React.ReactNode;
  className?: string;
  /** Additional classes for the value container */
  valueClassName?: string;
};

/**
 * A reusable stat/metric card used across dashboard pages.
 *
 * Renders a small uppercase label above a prominent value in a rounded card.
 *
 * @example
 * <StatCard label="Total Nodes">42</StatCard>
 * <StatCard label="CPU" valueClassName="text-emerald-500">12%</StatCard>
 */
export function StatCard({ label, children, className, valueClassName }: StatCardProps) {
  return (
    <div className={cn("rounded-2xl border border-border/60 bg-background/70 p-4", className)}>
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={cn("mt-2 text-2xl font-semibold text-foreground", valueClassName)}>{children}</div>
    </div>
  );
}

type StatCardSmallProps = {
  label: string;
  value: string;
  className?: string;
};

/**
 * A compact variant of StatCard for detail panels.
 * Renders a small label with a text-sm value.
 */
export function StatCardSmall({ label, value, className }: StatCardSmallProps) {
  return (
    <div className={cn("rounded-2xl border border-border/60 bg-background/70 p-4", className)}>
      <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{label}</div>
      <div className="mt-2 break-all text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}
