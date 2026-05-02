import * as React from "react";
import { cn } from "@/shared/utils/cn";

type EmptyStateProps = {
  children: React.ReactNode;
  className?: string;
};

/**
 * A placeholder for empty lists, tables, or detail panels.
 *
 * @example
 * {items.length === 0 ? <EmptyState>No items found.</EmptyState> : <ItemList ... />}
 */
export function EmptyState({ children, className }: EmptyStateProps) {
  return (
    <div className={cn("rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground", className)}>
      {children}
    </div>
  );
}
