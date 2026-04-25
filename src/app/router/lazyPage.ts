import { createElement, type ComponentType, type ComponentProps } from "react";

export type PreloadableLazyComponent<T extends ComponentType<any> = ComponentType<any>> = ((props: ComponentProps<T>) => ReturnType<typeof createElement>) & {
  preload: () => Promise<T>;
};

export function lazyPage<T extends ComponentType<any>, K extends string>(
  load: () => Promise<Record<K, T>>,
  exportName: K,
): PreloadableLazyComponent<T> {
  let LoadedComponent: T | null = null;
  let loadError: unknown;
  let pendingLoad: Promise<T> | null = null;

  const preload = async () => {
    if (LoadedComponent) {
      return LoadedComponent;
    }
    if (loadError) {
      throw loadError;
    }
    if (!pendingLoad) {
      pendingLoad = load()
        .then((module) => {
          LoadedComponent = module[exportName];
          return LoadedComponent;
        })
        .catch((error) => {
          loadError = error;
          throw error;
        })
        .finally(() => {
          pendingLoad = null;
        });
    }

    return pendingLoad;
  };

  const Component = ((props: ComponentProps<T>) => {
    if (LoadedComponent) {
      return createElement(LoadedComponent, props);
    }
    if (loadError) {
      throw loadError;
    }
    throw preload();
  }) as PreloadableLazyComponent<T>;

  Component.preload = preload;

  return Component;
}
