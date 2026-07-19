// 通用 debounce 工具（review-P1 #31 引入）。
//
// 项目里多处搜索/数字输入原本「每字符一次请求」，需要一个统一的 debounce。
// 用 setTimeout + closure 实现，cancel 通过返回值的 cancel() 调用。
// 不引入 lodash 等依赖，保持产物体积。

export type DebouncedFunction<A extends unknown[]> = {
  (...args: A): void;
  cancel(): void;
};

export function debounce<A extends unknown[]>(
  fn: (...args: A) => void,
  delayMs: number,
): DebouncedFunction<A> {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const wrapped = (...args: A) => {
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, delayMs);
  };

  wrapped.cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return wrapped;
}
