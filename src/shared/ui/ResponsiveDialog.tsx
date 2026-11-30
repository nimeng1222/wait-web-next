import { useEffect, useRef, type ReactNode } from "react";

import { Card } from "@/shared/ui/Card";
import { cn } from "@/shared/utils/cn";

// 对话框内可聚焦元素的选择器。模块级常量，不参与任何依赖数组。
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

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
  const dialogRef = useRef<HTMLDivElement>(null);
  // 打开对话框前的焦点位置，关闭时要还回去。
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  // onClose 在调用点几乎都是内联箭头函数（onClose={() => setOpen(false)}），
  // 每次父组件渲染都是一个新身份。所以它**绝不能**进下面两个 effect 的依赖数组 ——
  // 否则用户每敲一个字符（父组件 setState → 重渲染 → 新 onClose）就重跑一次 effect，
  // 焦点被抢回第一个输入框，表单彻底没法用。用 ref 持有最新回调。
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // 打开时把焦点移进对话框，关闭时还回去。
  //
  // 声明了 aria-modal="true" 却不管焦点，对键盘和读屏用户来说等于对话框根本没打开：
  // 焦点留在背后的页面上，Tab 直接走进被遮罩盖住的内容里。
  // review-2026-07-26 P2
  useEffect(() => {
    if (!open) {
      return;
    }

    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;

    const root = dialogRef.current;
    const first = root?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    if (first) {
      first.focus();
    } else {
      root?.focus();
    }

    return () => {
      // 还原焦点前确认目标还在文档里：触发对话框的按钮可能已经随之卸载。
      const previous = previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      if (previous && previous.isConnected) {
        previous.focus();
      }
    };
  }, [open]);

  // ESC 关闭 + Tab 焦点陷阱。
  useEffect(() => {
    if (!open) {
      return;
    }

    const getFocusable = () => {
      const root = dialogRef.current;
      if (!root) return [] as HTMLElement[];
      return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.hasAttribute("hidden") && el.getAttribute("aria-hidden") !== "true",
      );
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }

      const items = getFocusable();
      if (items.length === 0) {
        // 没有可聚焦内容时把焦点锁在容器上，避免 Tab 逃到背景页面。
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = !!active && !!dialogRef.current?.contains(active);

      // 焦点停在对话框容器本身时（点了标题或空白处，容器带 tabIndex=-1 会接住焦点），
      // 它既不是 first 也不是 last，而 contains() 对自身返回 true，所以 inside 也成立
      // —— 于是下面两个分支都不触发，Shift+Tab 直接把焦点交还给背景页面，焦点陷阱破了。
      // 容器不是可 Tab 到的内容，正向/反向都应当直接跳到陷阱的两端。
      // review-2026-07-27 low
      if (active === dialogRef.current) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && (active === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm overscroll-contain sm:items-center sm:p-4",
        overlayClassName,
      )}
      role="presentation"
      onClick={onClose}
    >
      <Card
        ref={dialogRef}
        tabIndex={-1}
        className={cn(
          "w-full max-h-[96vh] overflow-hidden rounded-t-2xl border-border bg-card shadow-[var(--wm-shadow-dialog)] sm:max-h-[92vh] sm:max-w-3xl sm:rounded-2xl",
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
