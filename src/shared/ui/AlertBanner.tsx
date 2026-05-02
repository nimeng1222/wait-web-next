import * as React from "react";
import { cn } from "@/shared/utils/cn";

type AlertBannerProps = {
  children: React.ReactNode;
  /** Visual severity of the alert. */
  variant?: "error" | "warning" | "info" | "success";
  className?: string;
};

const variantStyles: Record<NonNullable<AlertBannerProps["variant"]>, string> = {
  error: "border-destructive/40 bg-destructive/10 text-destructive",
  warning: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  info: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
};

/**
 * A simple inline alert banner for error messages, warnings, or informational
 * notices. Used across admin pages to surface submit errors and status messages.
 *
 * @example
 * <AlertBanner variant="error">{errorMessage}</AlertBanner>
 * <AlertBanner variant="warning">Feature is disabled.</AlertBanner>
 */
export function AlertBanner({ children, variant = "error", className }: AlertBannerProps) {
  return (
    <div className={cn("rounded-2xl border px-4 py-3 text-sm", variantStyles[variant], className)}>
      {children}
    </div>
  );
}
