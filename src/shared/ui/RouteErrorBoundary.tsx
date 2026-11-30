import { Component, type ErrorInfo, type ReactNode } from "react";
import { bumpLazyRetryEpoch } from "@/app/router/lazyPage";

type RouteErrorBoundaryProps = {
  children: ReactNode;
  // resetKey 变化时（通常传路由 pathname）自动复位，避免切换页面后仍停留在错误态。
  resetKey?: string;
  // 可选本地化文案（class 组件无法直接用 useLang hook，由布局层经 props 传入）。
  copy?: {
    title?: string;
    description?: string;
    retry?: string;
  };
};

type RouteErrorBoundaryState = {
  hasError: boolean;
  prevResetKey?: string;
};

// RouteErrorBoundary 路由级错误边界（review-fix Q-L4）：隔离单个懒加载页面的渲染崩溃，
// 只替换主内容区，不像全局 AppErrorBoundary 那样让整个 app shell（侧边栏/导航）一起白屏。
export class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): Partial<RouteErrorBoundaryState> {
    return { hasError: true };
  }

  static getDerivedStateFromProps(
    props: RouteErrorBoundaryProps,
    state: RouteErrorBoundaryState,
  ): Partial<RouteErrorBoundaryState> | null {
    if (state.prevResetKey !== props.resetKey) {
      if (state.hasError) {
        bumpLazyRetryEpoch();
      }
      return { hasError: false, prevResetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Route crashed", error, info);
  }

  render() {
    if (this.state.hasError) {
      const copy = this.props.copy ?? {};
      return (
        <div className="mx-auto grid max-w-xl gap-4 rounded-2xl border border-border/60 bg-card/80 p-6 shadow-sm">
          <div className="text-sm font-medium text-primary">{copy.title ?? "Page Error"}</div>
          <h2 className="text-xl font-semibold">{copy.description ?? "This page failed to render"}</h2>
          <button
            type="button"
            className="h-10 w-fit rounded-lg border border-input bg-background px-4 text-sm font-medium transition-colors hover:bg-secondary/40"
            onClick={() => {
              bumpLazyRetryEpoch();
              this.setState({ hasError: false });
            }}
          >
            {copy.retry ?? "Retry"}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
