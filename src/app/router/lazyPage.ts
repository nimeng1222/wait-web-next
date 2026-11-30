import { createElement, type ComponentType, type ComponentProps } from "react";

// review-2026-11-30 P2-22: monotonic retry epoch shared with RouteErrorBoundary.
// Keeping a render failure bound to the epoch prevents React 19 StrictMode /
// concurrent error-recovery re-renders from clearing the error prematurely,
// while clicking Retry or changing routes deterministically triggers a fresh load().
let lazyRetryEpoch = 0;

export function bumpLazyRetryEpoch() {
  lazyRetryEpoch += 1;
}

export type PreloadableLazyComponent<T extends ComponentType<any> = ComponentType<any>> = ((props: ComponentProps<T>) => ReturnType<typeof createElement>) & {
  preload: () => Promise<T>;
};

export function lazyPage<T extends ComponentType<any>, K extends string>(
  load: () => Promise<Record<K, T>>,
  exportName: K,
): PreloadableLazyComponent<T> {
  let LoadedComponent: T | null = null;
  let pendingLoad: Promise<T> | null = null;
  let renderAwaitingLoad = false;
  let lastRenderFailure: { error: unknown; epoch: number } | null = null;

  const preload = () => {
    if (LoadedComponent) {
      return Promise.resolve(LoadedComponent);
    }
    if (!pendingLoad) {
      lastRenderFailure = null;
      const attemptEpoch = lazyRetryEpoch;
      const next = load()
        .then((module) => {
          LoadedComponent = module[exportName];
          renderAwaitingLoad = false;
          lastRenderFailure = null;
          return LoadedComponent;
        })
        .catch((error) => {
          if (renderAwaitingLoad) {
            lastRenderFailure = { error, epoch: attemptEpoch };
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
    if (lastRenderFailure) {
      if (lastRenderFailure.epoch === lazyRetryEpoch) {
        throw lastRenderFailure.error;
      }
      lastRenderFailure = null;
    }
    renderAwaitingLoad = true;
    throw preload();
  }) as PreloadableLazyComponent<T>;

  Component.preload = preload;

  return Component;
}
