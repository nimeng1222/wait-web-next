import { createElement, type ComponentType, type ComponentProps } from "react";

export type PreloadableLazyComponent<T extends ComponentType<any> = ComponentType<any>> = ((props: ComponentProps<T>) => ReturnType<typeof createElement>) & {
  preload: () => Promise<T>;
};

export function lazyPage<T extends ComponentType<any>, K extends string>(
  load: () => Promise<Record<K, T>>,
  exportName: K,
): PreloadableLazyComponent<T> {
  let LoadedComponent: T | null = null;
  let pendingLoad: Promise<T> | null = null;
  // review-2026-11-30 P2-22: do not permanently latch loadError. Only surface a rejection once
  // to the suspended render / RouteErrorBoundary, and clear pendingLoad on failure so Retry
  // (or a subsequent preload) actually starts a fresh load().
  let renderAwaitingLoad = false;
  let pendingRenderError: { error: unknown } | null = null;

  const preload = () => {
    if (LoadedComponent) {
      return Promise.resolve(LoadedComponent);
    }
    if (!pendingLoad) {
      pendingRenderError = null;
      const next = load()
        .then((module) => {
          LoadedComponent = module[exportName];
          renderAwaitingLoad = false;
          return LoadedComponent;
        })
        .catch((error) => {
          if (renderAwaitingLoad) {
            pendingRenderError = { error };
            renderAwaitingLoad = false;
          }
          throw error;
        })
        .finally(() => {
          if (pendingLoad === next) {
            pendingLoad = null;
          }
        });
      pendingLoad = next;
    }

    return pendingLoad;
  };

  const Component = ((props: ComponentProps<T>) => {
    if (LoadedComponent) {
      return createElement(LoadedComponent, props);
    }
    if (pendingRenderError) {
      const current = pendingRenderError;
      queueMicrotask(() => {
        if (pendingRenderError === current) {
          pendingRenderError = null;
        }
      });
      throw current.error;
    }
    renderAwaitingLoad = true;
    throw preload();
  }) as PreloadableLazyComponent<T>;

  Component.preload = preload;

  return Component;
}
