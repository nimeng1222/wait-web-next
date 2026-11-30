import * as React from "react";
import { cn } from "@/shared/utils/cn";

type EmptyStateProps = {
  children: React.ReactNode;
  className?: string;
};

export function EmptyState({ children, className }: EmptyStateProps) {
  return (
    <div className={cn("wm-surface-subtle rounded-xl border border-dashed border-border px-4 py-12 text-center text-sm text-muted-foreground", className)}>
      {children}
    </div>
  );
}
