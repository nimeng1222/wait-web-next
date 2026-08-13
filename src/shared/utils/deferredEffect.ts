export function deferEffectTask(task: () => void | (() => void)): () => void {
  let cleanup: void | (() => void);
  const timer = window.setTimeout(() => {
    cleanup = task();
  }, 0);

  return () => {
    window.clearTimeout(timer);
    cleanup?.();
  };
}
