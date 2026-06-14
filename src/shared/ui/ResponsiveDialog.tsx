import { useEffect, type ReactNode } from "react";

import { Card } from "@/shared/ui/Card";
import { cn } from "@/shared/utils/cn";

export function ResponsiveDialog({
  open,
  onClose,
  children,
  className,
  overlayClassName,
  "aria-labelledby": ariaLabelledBy,
  "aria-label": ariaLabel,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  overlayClassName?: string;
  /** 标题元素的 id，用于将对话框与其标题关联（无障碍）。 */
  "aria-labelledby"?: string;
  /** 无可见标题时提供可访问名称（与 aria-labelledby 二选一）。 */
  "aria-label"?: string;
}) {
  // ESC 键关闭：仅在对话框打开时监听，避免影响其它按键交互。
  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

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
        aria-labelledby={ariaLabelledBy}
        aria-label={ariaLabel}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </Card>
    </div>
  );
}
