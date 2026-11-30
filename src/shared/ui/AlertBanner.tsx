import * as React from "react";
import { cn } from "@/shared/utils/cn";

type AlertBannerProps = {
  children: React.ReactNode;
  /** Visual severity of the alert. */
  variant?: "error" | "warning" | "info" | "success";
  className?: string;
};

const variantStyles: Record<NonNullable<AlertBannerProps["variant"]>, string> = {
  error: "border-destructive/35 bg-destructive/10 text-destructive",
  warning: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  info: "border-primary/35 bg-primary/10 text-primary",
  success: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

export function AlertBanner({ children, variant = "error", className }: AlertBannerProps) {
  return (
    <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", variantStyles[variant], className)}>
      {children}
    </div>
  );
}
