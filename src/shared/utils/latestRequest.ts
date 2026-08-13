export type LatestRequestCancelReason = "superseded" | "cancelled" | "disposed";

export type LatestRequestResult<T> =
  | { status: "success"; data: T }
  | { status: "error"; error: unknown }
  | { status: "timeout"; error: RequestTimeoutError }
  | { status: "cancelled"; reason: LatestRequestCancelReason };

export type LatestRequestOptions = {
  timeoutMs?: number;
};

export class RequestTimeoutError extends Error {
  timeoutMs: number;

  constructor(timeoutMs: number) {
    super(`Request timed out after ${timeoutMs} ms`);
    this.name = "RequestTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

type ActiveRequest = {
  controller: AbortController;
  cancelReason: LatestRequestCancelReason | null;
  timedOut: boolean;
};

export class LatestRequestCoordinator {
  private active: ActiveRequest | null = null;
  private disposed = false;

  constructor(private readonly defaultTimeoutMs = 15_000) {}

  async run<T>(
    request: (signal: AbortSignal) => Promise<T>,
    options: LatestRequestOptions = {},
  ): Promise<LatestRequestResult<T>> {
    if (this.disposed) {
      return { status: "cancelled", reason: "disposed" };
    }

    this.cancel("superseded");
    const current: ActiveRequest = {
      controller: new AbortController(),
      cancelReason: null,
      timedOut: false,
    };
    this.active = current;

    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const abortHandler = () => {
      rejectAbort(current.controller.signal.reason ?? new DOMException("Request aborted", "AbortError"));
    };
    let rejectAbort!: (reason?: unknown) => void;
    const abortPromise = new Promise<never>((_resolve, reject) => {
      rejectAbort = reject;
      current.controller.signal.addEventListener("abort", abortHandler, { once: true });
    });
    const timeout = timeoutMs > 0
      ? window.setTimeout(() => {
        current.timedOut = true;
        current.controller.abort(new RequestTimeoutError(timeoutMs));
      }, timeoutMs)
      : undefined;

    try {
      const data = await Promise.race([request(current.controller.signal), abortPromise]);
      if (current.controller.signal.aborted || this.active !== current) {
        return { status: "cancelled", reason: current.cancelReason ?? "cancelled" };
      }
      return { status: "success", data };
    } catch (error) {
      if (current.timedOut) {
        return { status: "timeout", error: new RequestTimeoutError(timeoutMs) };
      }
      if (current.controller.signal.aborted || this.active !== current) {
        return { status: "cancelled", reason: current.cancelReason ?? "cancelled" };
      }
      return { status: "error", error };
    } finally {
      current.controller.signal.removeEventListener("abort", abortHandler);
      if (timeout !== undefined) window.clearTimeout(timeout);
      if (this.active === current) this.active = null;
    }
  }

  cancel(reason: LatestRequestCancelReason = "cancelled") {
    const current = this.active;
    if (!current) return;
    current.cancelReason = reason;
    current.controller.abort();
    if (this.active === current) this.active = null;
  }

  activate() {
    this.disposed = false;
  }

  dispose() {
    this.disposed = true;
    this.cancel("disposed");
  }
}
