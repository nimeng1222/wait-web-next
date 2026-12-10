import { requestRaw } from "@/shared/utils/http";

export interface JSONRPC2Request<T = unknown> {
  jsonrpc: "2.0";
  method: string;
  params?: T;
  id?: string | number | null;
}

export interface JSONRPC2SuccessResponse<T = unknown> {
  jsonrpc: "2.0";
  result: T;
  id: string | number | null;
}

export interface JSONRPC2Error {
  code: number;
  message: string;
  data?: unknown;
}

export interface JSONRPC2ErrorResponse {
  jsonrpc: "2.0";
  error: JSONRPC2Error;
  id: string | number | null;
}

/**
 * RPC 业务错误：服务端返回了 JSON-RPC error 响应（比如权限不足、参数错误）。
 *
 * call() 默认会在 WS 失败时回退到 HTTP 重试，但业务错误绝不能回退——否则写操作
 * 可能被重复执行，读操作会得到「错误被吞掉后的 HTTP 重试结果」（review-P1 #26）。
 * 用专门的错误类标记，catch 时区分对待。
 */
export class RPC2BusinessError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(`RPC Error ${code}: ${message}`);
    this.name = "RPC2BusinessError";
    this.code = code;
  }
}

export type JSONRPC2Response<T = unknown> = JSONRPC2SuccessResponse<T> | JSONRPC2ErrorResponse;
export type JSONRPC2BatchRequest = JSONRPC2Request[];
export type JSONRPC2BatchResponse = JSONRPC2Response[];

export const RPC2ConnectionState = {
  DISCONNECTED: "disconnected",
  CONNECTING: "connecting",
  CONNECTED: "connected",
  RECONNECTING: "reconnecting",
  ERROR: "error",
} as const;

export type RPC2ConnectionStateType = (typeof RPC2ConnectionState)[keyof typeof RPC2ConnectionState];

export interface RPC2ConnectionOptions {
  autoConnect?: boolean;
  autoReconnect?: boolean;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
  requestTimeout?: number;
  enableHeartbeat?: boolean;
  heartbeatInterval?: number;
  headers?: Record<string, string>;
}

export interface RPC2CallOptions {
  timeout?: number;
  notification?: boolean;
  /**
   * 幂等请求（只读方法）允许在 WS 超时/网络错误时回退到 HTTP 重试。
   *
   * 默认 false：非幂等请求只在"连接本来就不可用"时走 HTTP，绝不重放
   * 可能已被服务端执行的请求（超时的写操作重放 = 重复执行）。
   * review-2026-10-25 N11
   */
  idempotent?: boolean;
}

export interface RPC2EventListeners {
  onConnect?: () => void;
  onDisconnect?: (event: RPC2DisconnectEvent) => void;
  onError?: (error: Error) => void;
  onReconnecting?: (attempt: number) => void;
  onMessage?: (data: unknown) => void;
}

export interface RPC2DisconnectEvent {
  code: number;
  reason: string;
  wasClean: boolean;
  message: string;
  retrySuppressed: boolean;
}

// 以下几个纯函数导出仅供单元测试使用（review-2026-07-26）。
//
// 它们原本是私有的，于是测试只能在 rpc2.test.js 里**照抄一份实现**再测那份副本 ——
// 那种测试即使真实代码写错了也照样绿，而且该文件还被 vitest.config.ts 显式 exclude 掉、
// CI 从来没跑过。现在导出真身，由 rpc2.envelope.test.ts 直接测。
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isValidJSONRPCId(value: unknown): value is string | number | null {
  return value === null || typeof value === "string" || (typeof value === "number" && Number.isFinite(value));
}

export function isValidJSONRPCError(value: unknown): value is JSONRPC2Error {
  return isRecord(value) && typeof value.code === "number" && typeof value.message === "string";
}

export function parseJSONRPCResponse<T = unknown>(value: unknown): JSONRPC2Response<T> {
  if (!isRecord(value) || value.jsonrpc !== "2.0" || !isValidJSONRPCId(value.id)) {
    throw new Error("Invalid RPC2 response envelope");
  }

  const hasResult = Object.prototype.hasOwnProperty.call(value, "result");
  const hasError = Object.prototype.hasOwnProperty.call(value, "error");

  if (hasResult === hasError) {
    throw new Error("Invalid RPC2 response payload");
  }

  if (hasError) {
    if (!isValidJSONRPCError(value.error)) {
      throw new Error("Invalid RPC2 error payload");
    }
    return value as unknown as JSONRPC2ErrorResponse;
  }

  return value as unknown as JSONRPC2SuccessResponse<T>;
}

// isNotificationFrame 判断一帧是否是 JSON-RPC notification（服务端主动推送，
// 有 method 字段、无 id）。这类帧不参与 request/response 匹配，由 onMessage 分发。
export function isNotificationFrame(value: unknown): boolean {
  return isRecord(value) && value.jsonrpc === "2.0" && typeof value.method === "string";
}

export function parseJSONRPCBatchResponse(value: unknown): JSONRPC2BatchResponse {
  if (!Array.isArray(value)) {
    throw new Error("Invalid RPC2 batch response payload");
  }

  return value.map((entry) => parseJSONRPCResponse(entry));
}

export function shouldSuppressReconnectForCloseCode(code: number) {
  // review-2026-12-10: RFC 6455 1001 Going Away is sent during graceful server restarts
  // and reverse-proxy (Nginx/Caddy) reloads; allow reconnect instead of halting permanently.
  if (code === 1000 || code === 1008) {
    return true;
  }
  if (code >= 4001 && code <= 4999) {
    return true;
  }
  return false;
}

export function buildDisconnectMessage(code: number, reason?: string) {
  const normalizedReason = typeof reason === "string" ? reason.trim() : "";
  switch (code) {
    case 1000:
      return normalizedReason || "WebSocket 连接已正常关闭";
    case 1001:
      return normalizedReason || "WebSocket 连接已关闭，服务端正在离线";
    case 1008:
      return normalizedReason || "WebSocket 连接被服务端策略拒绝 (1008)";
    case 1011:
      return normalizedReason || "WebSocket 连接因服务端内部错误关闭 (1011)";
    default:
      if (code >= 4001 && code <= 4999) {
        return normalizedReason || `WebSocket 连接被服务端拒绝 (code=${code})`;
      }
      return normalizedReason || `WebSocket 连接已关闭 (code=${code})`;
  }
}

export class RPC2Client {
  private ws: WebSocket | null = null;
  private connectionGeneration = 0;
  private cancelConnectAttempt?: (error: Error) => void;
  private connectionState: RPC2ConnectionStateType = RPC2ConnectionState.DISCONNECTED;
  private requestId = 0;
  private pendingRequests = new Map<
    string | number,
    {
      resolve: (value: unknown) => void;
      reject: (reason?: unknown) => void;
      timeout?: ReturnType<typeof setTimeout>;
    }
  >();
  private reconnectAttempts = 0;
  private reconnectTimeout?: ReturnType<typeof setTimeout>;
  private heartbeatInterval?: ReturnType<typeof setInterval>;
  // 最近一次收到任意入站帧的时刻（含推送、应答、心跳回帧）。
  // 心跳 tick 用它判定半开连接：TCP 层不报错时，静默丢包会让
  // connectionState 永远是 connected，降级轮询永远不触发（review-2026-10-25 N10）。
  private lastInboundAt = 0;
  // 运行时重连开关（review-P1 #33）。
  // 区别于 options.autoReconnect（用户配置，不应被 disconnect 改写）：
  // disconnect() 置 false 阻止正在关闭的连接触发重连；connect() 重置回 true。
  // 这样 StrictMode 双调用 cleanup → disconnect → 重新 mount → connect 后，
  // autoReconnect 行为完全恢复，不会永久冻结。
  private shouldReconnect = true;
  private eventListeners: RPC2EventListeners = {};

  private readonly baseUrl: string;
  private readonly options: Required<RPC2ConnectionOptions>;
  // review-2026-11-30 P1-12: cap exponential reconnect backoff at 30s.
  private static readonly MAX_RECONNECT_DELAY_MS = 30000;

  constructor(baseUrl = "/api/rpc2", options: RPC2ConnectionOptions = {}) {
    this.baseUrl = baseUrl;
    const { headers, ...restOptions } = options;
    this.options = {
      autoConnect: true,
      autoReconnect: true,
      reconnectInterval: 3000,
      // review-2026-12-10: default to unlimited retries with capped exponential backoff + jitter
      // (while preserving configurable maxReconnectAttempts for callers and tests).
      maxReconnectAttempts: Number.POSITIVE_INFINITY,
      requestTimeout: 30000,
      enableHeartbeat: true,
      heartbeatInterval: 15000,
      ...restOptions,
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
    };

    if (this.options.autoConnect) {
      this.autoConnect();
    }
  }

  get state(): RPC2ConnectionStateType {
    return this.connectionState;
  }

  setEventListeners(listeners: RPC2EventListeners) {
    this.eventListeners = { ...this.eventListeners, ...listeners };
  }

  async connect(): Promise<void> {
    if (
      this.connectionState === RPC2ConnectionState.CONNECTED ||
      this.connectionState === RPC2ConnectionState.CONNECTING
    ) {
      return;
    }

    // 重置运行时重连开关（review-P1 #33）：disconnect 时置 false，connect 时恢复。
    this.shouldReconnect = true;

    this.setConnectionState(RPC2ConnectionState.CONNECTING);
    const generation = ++this.connectionGeneration;
    let ws: WebSocket | null = null;

    try {
      const socket = new WebSocket(this.getWebSocketUrl());
      ws = socket;
      this.ws = socket;
      this.setupWebSocketHandlers(socket, generation);

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        let timeout: ReturnType<typeof setTimeout> | undefined;

        const cleanup = () => {
          if (timeout) {
            clearTimeout(timeout);
          }
          socket.removeEventListener("open", handleOpen);
          socket.removeEventListener("error", handleError);
          if (this.cancelConnectAttempt === cancel) {
            this.cancelConnectAttempt = undefined;
          }
        };

        const settle = (callback: () => void) => {
          if (settled) {
            return;
          }
          settled = true;
          cleanup();
          callback();
        };

        const handleOpen = () => {
          if (!this.isCurrentWebSocket(socket, generation)) {
            settle(() => reject(new Error("WebSocket 连接已被替换")));
            return;
          }
          settle(resolve);
        };
        const handleError = () => {
          settle(() => reject(new Error("WebSocket 连接失败")));
        };
        const cancel = (error: Error) => {
          settle(() => reject(error));
        };

        this.cancelConnectAttempt = cancel;
        timeout = setTimeout(() => cancel(new Error("WebSocket 连接超时")), 10000);
        socket.addEventListener("open", handleOpen, { once: true });
        socket.addEventListener("error", handleError, { once: true });
      });
    } catch (error) {
      // review-2026-08-16 P2-18: a timed-out or failed socket must be retired
      // before another connection can start. Stale events are ignored by the
      // identity + generation guards installed below.
      const isCurrentAttempt =
        this.connectionGeneration === generation &&
        (ws === null || this.ws === ws);
      if (isCurrentAttempt) {
        if (ws) {
          this.retireWebSocket(ws, generation);
        }
        this.setConnectionState(RPC2ConnectionState.ERROR);
        this.eventListeners.onError?.(error as Error);
      }
      throw error;
    }
  }

  disconnect() {
    // 注意：不要永久修改 this.options.autoReconnect（review-P1 #33）。
    // 原实现写死 this.options.autoReconnect = false，StrictMode 双调用 effect cleanup
    // 后，重新 mount 时 autoReconnect 仍是 false，WS 永久不重连，仪表盘冻结。
    // 现在用局部 shouldReconnect 标志位控制本次 disconnect 的行为，
    // options.autoReconnect 保持用户原始配置不变，便于下次 connect 复用。
    this.shouldReconnect = false;

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = undefined;
    }

    this.stopHeartbeat();
    this.cancelConnectAttempt?.(new Error("连接已断开"));

    if (this.ws) {
      this.retireWebSocket(this.ws, this.connectionGeneration);
    }

    this.setConnectionState(RPC2ConnectionState.DISCONNECTED);
    this.clearPendingRequests(new Error("连接已断开"));
  }

  /**
   * 立即触发重连（如浏览器恢复在线或标签页回到前台）。
   * 仅在允许重连且当前未连接/未连接中时生效；已因策略拒绝（retrySuppressed）
   * 或显式 disconnect() 关闭的连接不会被擅自重启。
   */
  reconnectNow() {
    if (!this.options.autoReconnect || !this.shouldReconnect) {
      return;
    }
    if (
      this.connectionState === RPC2ConnectionState.CONNECTED ||
      this.connectionState === RPC2ConnectionState.CONNECTING
    ) {
      return;
    }
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = undefined;
    }
    this.reconnectAttempts = 0;
    this.setConnectionState(RPC2ConnectionState.DISCONNECTED);
    this.connect().catch(() => {
      this.scheduleReconnect();
    });
  }

  scheduleReconnect() {
    if (
      !this.reconnectTimeout &&
      this.connectionState !== RPC2ConnectionState.CONNECTED &&
      this.connectionState !== RPC2ConnectionState.CONNECTING &&
      this.connectionState !== RPC2ConnectionState.RECONNECTING &&
      this.options.autoReconnect &&
      this.shouldReconnect &&
      this.reconnectAttempts < this.options.maxReconnectAttempts
    ) {
      this.attemptReconnect();
    }
  }

  async callViaWebSocket<TParams = unknown, TResult = unknown>(
    method: string,
    params?: TParams,
    options: RPC2CallOptions = {},
  ): Promise<TResult> {
    if (this.connectionState !== RPC2ConnectionState.CONNECTED) {
      throw new Error("WebSocket 未连接");
    }

    const request: JSONRPC2Request<TParams> = {
      jsonrpc: "2.0",
      method,
      params,
      id: options.notification ? undefined : this.generateRequestId(),
    };

    if (options.notification) {
      this.sendMessage(request);
      return undefined as TResult;
    }

    return new Promise<TResult>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(request.id!);
        reject(new Error(`请求超时: ${method}`));
      }, this.getRequestTimeout(options.timeout));

      this.pendingRequests.set(request.id!, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timeout,
      });

      this.sendMessage(request);
    });
  }

  async callViaHTTP<TParams = unknown, TResult = unknown>(
    method: string,
    params?: TParams,
    options: RPC2CallOptions = {},
  ): Promise<TResult> {
    const request: JSONRPC2Request<TParams> = {
      jsonrpc: "2.0",
      method,
      params,
      id: options.notification ? undefined : this.generateRequestId(),
    };

    const response = await requestRaw(this.baseUrl, {
      method: "POST",
      headers: this.options.headers,
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(this.getRequestTimeout(options.timeout)),
    });

    if (options.notification) {
      return undefined as TResult;
    }

    const jsonResponse = parseJSONRPCResponse<TResult>(await response.json());

    if ("error" in jsonResponse) {
      throw new RPC2BusinessError(jsonResponse.error.code, jsonResponse.error.message);
    }

    return jsonResponse.result;
  }

  async batchCall(
    requests: Array<{
      method: string;
      params?: unknown;
      notification?: boolean;
    }>,
    options: Pick<RPC2CallOptions, "timeout"> = {},
  ) {
    const batchRequest: JSONRPC2BatchRequest = requests.map((request) => ({
      jsonrpc: "2.0",
      method: request.method,
      params: request.params,
      id: request.notification ? undefined : this.generateRequestId(),
    }));

    const response = await requestRaw(this.baseUrl, {
      method: "POST",
      headers: this.options.headers,
      body: JSON.stringify(batchRequest),
      signal: AbortSignal.timeout(this.getRequestTimeout(options.timeout)),
    });

    const jsonResponse = parseJSONRPCBatchResponse(await response.json());

    return jsonResponse.map((result) => {
      if ("error" in result) {
        throw new RPC2BusinessError(result.error.code, result.error.message);
      }

      return result.result;
    });
  }

  async call<TParams = unknown, TResult = unknown>(
    method: string,
    params?: TParams,
    options: RPC2CallOptions = {},
  ): Promise<TResult> {
    // review-2026-11-30 P1-12: respect shouldReconnect (cleared on disconnect or retrySuppressed close)
    // so call() does not keep auto-reconnecting against a policy-rejected endpoint.
    if (
      this.options.autoConnect &&
      this.shouldReconnect &&
      (this.connectionState === RPC2ConnectionState.DISCONNECTED ||
        this.connectionState === RPC2ConnectionState.ERROR)
    ) {
      this.autoConnect();
    }

    if (this.connectionState === RPC2ConnectionState.CONNECTED) {
      try {
        return await this.callViaWebSocket(method, params, options);
      } catch (error) {
        // 业务错误（权限不足、参数错误等）绝不回退到 HTTP：
        // 1) 写操作回退会导致重复执行（如重复扣费、重复创建）；
        // 2) 读操作回退会拿到「错误被吞掉后的重试结果」，掩盖真实错误。
        // 只有网络/超时/连接类错误才考虑回退，且仅限显式声明幂等的请求：
        // 超时意味着服务端可能已经执行，重放非幂等写操作会重复执行。
        // review-P1 #26、review-2026-10-25 N11
        if (error instanceof RPC2BusinessError || !options.idempotent) {
          throw error;
        }
        return this.callViaHTTP(method, params, options);
      }
    }

    // 连接本来就不可用：请求从未在 WS 上发出，走 HTTP 不构成重放。
    return this.callViaHTTP(method, params, options);
  }

  private autoConnect() {
    if (
      !this.shouldReconnect ||
      (this.connectionState !== RPC2ConnectionState.DISCONNECTED &&
        this.connectionState !== RPC2ConnectionState.ERROR)
    ) {
      return;
    }

    this.connect().catch((error) => {
      console.warn("自动连接失败:", error instanceof Error ? error.message : error);
    });
  }

  private getWebSocketUrl() {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}${this.baseUrl}`;
  }

  private setupWebSocketHandlers(ws: WebSocket, generation: number) {
    ws.onopen = () => {
      if (!this.isCurrentWebSocket(ws, generation)) {
        return;
      }
      this.setConnectionState(RPC2ConnectionState.CONNECTED);
      this.reconnectAttempts = 0;
      this.startHeartbeat();
      this.eventListeners.onConnect?.();
    };

    ws.onmessage = (event) => {
      if (!this.isCurrentWebSocket(ws, generation)) {
        return;
      }
      // 任何入站帧都说明链路仍然通畅（推送、应答、心跳回帧均算）。
      this.lastInboundAt = Date.now();
      try {
        const parsed: unknown = JSON.parse(event.data);
        // 服务端推送的 notification（{jsonrpc:"2.0", method:"...", params:{...}}，无 id）
        // 不走 request/response 匹配路径；parseJSONRPCResponse 会因缺少 id 而抛错。
        // 先识别 notification 分支，直接交给 onMessage（RpcProvider 据此分发 dashboard:update）。
        if (isNotificationFrame(parsed)) {
          this.eventListeners.onMessage?.(parsed);
          return;
        }
        const data = parseJSONRPCResponse(parsed);
        this.handleMessage(data);
        this.eventListeners.onMessage?.(data);
      } catch (error) {
        console.error("解析 WebSocket 消息失败:", error);
      }
    };

    ws.onclose = (event) => {
      if (!this.isCurrentWebSocket(ws, generation)) {
        return;
      }
      const message = buildDisconnectMessage(event.code, event.reason);
      const retrySuppressed = shouldSuppressReconnectForCloseCode(event.code);
      // review-2026-11-30 P1-12: enforce retrySuppressed by disabling shouldReconnect
      // until an explicit connect() is invoked.
      if (retrySuppressed) {
        this.shouldReconnect = false;
      }
      this.cancelConnectAttempt?.(new Error(message));
      this.releaseWebSocket(ws, generation);
      this.setConnectionState(RPC2ConnectionState.DISCONNECTED);
      this.stopHeartbeat();
      this.clearPendingRequests(new Error(message));
      this.eventListeners.onDisconnect?.({
        code: event.code,
        reason: event.reason,
        wasClean: event.wasClean,
        message,
        retrySuppressed,
      });

      if (
        this.options.autoReconnect &&
        this.shouldReconnect &&
        !retrySuppressed &&
        this.reconnectAttempts < this.options.maxReconnectAttempts
      ) {
        this.attemptReconnect();
        return;
      }

      if (event.code !== 1000 && event.code !== 1001) {
        this.eventListeners.onError?.(new Error(message));
      }
    };

    ws.onerror = () => {
      if (!this.isCurrentWebSocket(ws, generation)) {
        return;
      }
      // The connect() catch path reports initial connection failures once.
      if (this.connectionState === RPC2ConnectionState.CONNECTING) {
        return;
      }
      this.eventListeners.onError?.(new Error("WebSocket 连接错误"));
    };
  }

  private isCurrentWebSocket(ws: WebSocket, generation: number) {
    return this.ws === ws && this.connectionGeneration === generation;
  }

  private detachWebSocketHandlers(ws: WebSocket) {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onclose = null;
    ws.onerror = null;
  }

  private releaseWebSocket(ws: WebSocket, generation: number) {
    if (!this.isCurrentWebSocket(ws, generation)) {
      return false;
    }

    this.ws = null;
    this.connectionGeneration += 1;
    this.detachWebSocketHandlers(ws);
    return true;
  }

  private retireWebSocket(ws: WebSocket, generation: number, code?: number, reason?: string) {
    if (!this.releaseWebSocket(ws, generation)) {
      return;
    }

    if (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN) {
      try {
        if (code !== undefined) {
          ws.close(code, reason);
        } else {
          ws.close();
        }
      } catch {
        // ignore close errors on an already dead socket
      }
    }
  }

  private handleMessage(data: JSONRPC2Response) {
    if (!data.id) {
      return;
    }

    const pending = this.pendingRequests.get(data.id);

    if (!pending) {
      return;
    }

    this.pendingRequests.delete(data.id);

    if (pending.timeout) {
      clearTimeout(pending.timeout);
    }

    if ("error" in data) {
      // 用 RPC2BusinessError 标记业务错误，让 call() 能区分「业务错误」和「网络错误」。
      // 业务错误绝不能回退到 HTTP 重试（review-P1 #26）。
      pending.reject(new RPC2BusinessError(data.error.code, data.error.message));
      return;
    }

    pending.resolve(data.result);
  }

  private sendMessage(message: JSONRPC2Request) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket 未连接");
    }

    this.ws.send(JSON.stringify(message));
  }

  private setConnectionState(state: RPC2ConnectionStateType) {
    this.connectionState = state;
  }

  private generateRequestId() {
    this.requestId += 1;
    return this.requestId;
  }

  private getRequestTimeout(timeout?: number) {
    const fallback =
      Number.isFinite(this.options.requestTimeout) && this.options.requestTimeout > 0
        ? this.options.requestTimeout
        : 30000;
    if (timeout === undefined) {
      return fallback;
    }
    return Number.isFinite(timeout) && timeout > 0 ? timeout : fallback;
  }

  private clearPendingRequests(error: Error) {
    for (const [, pending] of this.pendingRequests) {
      if (pending.timeout) {
        clearTimeout(pending.timeout);
      }

      pending.reject(error);
    }

    this.pendingRequests.clear();
  }

  private startHeartbeat() {
    if (!this.options.enableHeartbeat || this.heartbeatInterval) {
      return;
    }

    this.lastInboundAt = Date.now();
    this.heartbeatInterval = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        return;
      }

      // review-2026-11-30 P1-11: half-open timeout must retire the blackholed socket
      // immediately and drive disconnect/reconnect instead of waiting for ws.close(4000)'s
      // onclose event (which may never fire on a blackholed TCP link).
      const silentFor = Date.now() - this.lastInboundAt;
      if (silentFor > this.options.heartbeatInterval * 3) {
        const deadSocket = this.ws;
        const generation = this.connectionGeneration;
        const message = buildDisconnectMessage(4000, "heartbeat timeout");
        this.stopHeartbeat();
        this.retireWebSocket(deadSocket, generation, 4000, "heartbeat timeout");
        this.setConnectionState(RPC2ConnectionState.DISCONNECTED);
        this.clearPendingRequests(new Error(message));
        this.eventListeners.onDisconnect?.({
          code: 4000,
          reason: "heartbeat timeout",
          wasClean: false,
          message,
          retrySuppressed: false,
        });

        if (
          this.options.autoReconnect &&
          this.shouldReconnect &&
          this.reconnectAttempts < this.options.maxReconnectAttempts
        ) {
          this.attemptReconnect();
        } else {
          this.eventListeners.onError?.(new Error(message));
        }
        return;
      }

      // review-2026-11-30 P1-11: include an id field so backend responds with
      // {"jsonrpc":"2.0","result":"pong","id":"hb-..."}, refreshing lastInboundAt.
      // handleMessage safely ignores unknown hb-* ids.
      this.ws.send(
        JSON.stringify({
          jsonrpc: "2.0",
          method: "rpc.ping",
          id: `hb-${this.generateRequestId()}`,
        }),
      );
    }, this.options.heartbeatInterval);
  }

  private stopHeartbeat() {
    if (!this.heartbeatInterval) {
      return;
    }

    clearInterval(this.heartbeatInterval);
    this.heartbeatInterval = undefined;
  }

  // review-2026-11-30 P1-12 / review-2026-12-10: capped exponential backoff (3s -> 30s)
  // with ±25% random jitter and safe exponent clamping for unlimited retries.
  private attemptReconnect() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = undefined;
    }

    this.reconnectAttempts += 1;
    this.setConnectionState(RPC2ConnectionState.RECONNECTING);
    this.eventListeners.onReconnecting?.(this.reconnectAttempts);

    const exponent = Math.min(this.reconnectAttempts - 1, 10);
    const baseDelay = Math.min(
      this.options.reconnectInterval * 2 ** exponent,
      RPC2Client.MAX_RECONNECT_DELAY_MS,
    );
    const jitterFactor = 0.75 + Math.random() * 0.5;
    const delay = Math.round(baseDelay * jitterFactor);

    this.reconnectTimeout = setTimeout(() => {
      this.reconnectTimeout = undefined;
      if (!this.options.autoReconnect || !this.shouldReconnect) {
        return;
      }
      if (typeof document !== "undefined" && document.hidden) {
        this.setConnectionState(RPC2ConnectionState.DISCONNECTED);
        return;
      }
      this.connect().catch(() => {
        // connect() already reports failures through onError once.
        this.scheduleReconnect();
      });
    }, delay);
  }
}
