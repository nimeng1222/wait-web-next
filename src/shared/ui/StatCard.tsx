import * as React from "react";
import { cn } from "@/shared/utils/cn";

type StatCardProps = {
  label: string;
  children: React.ReactNode;
  className?: string;
  /** Additional classes for the value container */
  valueClassName?: string;
};

export function StatCard({ label, children, className, valueClassName }: StatCardProps) {
  return (
    <div className={cn("wm-surface-subtle rounded-xl border border-border/80 px-4 py-3.5", className)}>
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</div>
      <div className={cn("mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground", valueClassName)}>{children}</div>
    </div>
  );
}

type StatCardSmallProps = {
  label: string;
  value: string;
  className?: string;
};

export function StatCardSmall({ label, value, className }: StatCardSmallProps) {
  return (
    <div className={cn("wm-surface-subtle rounded-xl border border-border/80 px-3.5 py-3", className)}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</div>
      <div className="mt-1.5 break-all font-mono text-xs font-medium text-foreground sm:text-sm">{value}</div>
    </div>
  );
}
