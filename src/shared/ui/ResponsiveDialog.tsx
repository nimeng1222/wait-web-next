import type { ReactNode } from "react";

import { Card } from "@/shared/ui/Card";
import { cn } from "@/shared/utils/cn";

export function ResponsiveDialog({
  open,
  onClose,
  children,
  className,
  overlayClassName,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  overlayClassName?: string;
}) {
  if (!open) {
    return null;
  }

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-0 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm overscroll-contain sm:items-center sm:p-4",
        overlayClassName,
      )}
      role="presentation"
      onClick={onClose}
    >
      <Card
        className={cn(
          "w-full max-h-[96vh] overflow-hidden rounded-t-3xl border-border/60 bg-card/95 shadow-2xl sm:max-h-[92vh] sm:max-w-3xl sm:rounded-3xl",
          className,
        )}
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </Card>
    </div>
  );
}
