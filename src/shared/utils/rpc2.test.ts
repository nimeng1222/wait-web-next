import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { ApiError } from "./http";
import { RPC2Client, RPC2ConnectionState } from "./rpc2";

// rpc2.ts 的推送测试：验证服务端 notification（无 id，有 method）能正确穿透 onMessage，
// 且不会因 parseJSONRPCResponse 的严格校验（要求 id）而被当成解析错误丢弃。
//
// 通过 mock globalThis.WebSocket 拿到一个可控的假连接，测试用 trigger() 模拟服务端发帧。

class MockWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static lastInstance: MockWebSocket | null = null;
  static instances: MockWebSocket[] = [];
  readyState = 0; // CONNECTING
  close = vi.fn(() => {
    this.readyState = MockWebSocket.CLOSED;
  });
  send = vi.fn<(data: string) => void>();

  // rpc2.ts 既用 on* 属性赋值（setupWebSocketHandlers），也用 addEventListener（connect）。
  // 用一个事件名 → 回调列表的 map 同时支持两者。
  private listeners: Record<string, Array<(ev: Event) => void>> = {
    open: [],
    message: [],
    close: [],
    error: [],
  };

  constructor(public url: string) {
    MockWebSocket.lastInstance = this;
    MockWebSocket.instances.push(this);
  }

  // on* 属性访问器：读写都落到 listeners 里，保持两套 API 一致。
  get onopen() {
    return this.listeners.open[0] ?? null;
  }
  set onopen(fn: ((ev: Event) => void) | null) {
    this.listeners.open = fn ? [fn] : [];
  }
  get onmessage() {
    return this.listeners.message[0] ?? null;
  }
  set onmessage(fn: ((ev: MessageEvent) => void) | null) {
    this.listeners.message = fn ? [fn as (ev: Event) => void] : [];
  }
  get onclose() {
    return this.listeners.close[0] ?? null;
  }
  set onclose(fn: ((ev: CloseEvent) => void) | null) {
    this.listeners.close = fn ? [fn as (ev: Event) => void] : [];
  }
  get onerror() {
    return this.listeners.error[0] ?? null;
  }
  set onerror(fn: ((ev: Event) => void) | null) {
    this.listeners.error = fn ? [fn] : [];
  }

  addEventListener(type: string, cb: (ev: Event) => void) {
    (this.listeners[type] ??= []).push(cb);
  }
  removeEventListener(type: string, cb: (ev: Event) => void) {
    this.listeners[type] = (this.listeners[type] ?? []).filter((c) => c !== cb);
  }

  // 测试辅助：模拟服务端推送一帧。
  trigger(payload: unknown) {
    for (const cb of this.listeners.message) {
      cb({ data: JSON.stringify(payload) } as unknown as Event);
    }
  }
  // 测试辅助：模拟连接建立。
  open() {
    this.readyState = MockWebSocket.OPEN;
    for (const cb of [...this.listeners.open]) {
      cb(new Event("open"));
    }
  }

  closeFromServer(code = 1006, reason = "") {
    this.readyState = MockWebSocket.CLOSED;
    for (const cb of [...this.listeners.close]) {
      cb({ code, reason, wasClean: code === 1000 } as unknown as Event);
    }
  }

  failConnect() {
    for (const cb of [...this.listeners.error]) {
      cb(new Event("error"));
    }
  }
}

describe("RPC2Client notification handling", () => {
  let originalWebSocket: typeof globalThis.WebSocket;

  beforeEach(() => {
    originalWebSocket = globalThis.WebSocket;
    MockWebSocket.lastInstance = null;
    MockWebSocket.instances = [];
    (globalThis as unknown as { WebSocket: typeof MockWebSocket }).WebSocket = MockWebSocket;
  });

  afterEach(() => {
    globalThis.WebSocket = originalWebSocket;
    vi.restoreAllMocks();
  });

  it("delivers a dashboard:update notification via onMessage", async () => {
    const client = new RPC2Client("/api/rpc2", { autoConnect: false });
    const onMessage = vi.fn();
    client.setEventListeners({ onMessage });

    client.connect();
    const ws = MockWebSocket.lastInstance!;
    ws.open();

    // 模拟服务端推送 notification（无 id）。
    ws.trigger({ jsonrpc: "2.0", method: "dashboard:update", params: { foo: "bar" } });

    expect(onMessage).toHaveBeenCalledTimes(1);
    const delivered = onMessage.mock.calls[0][0] as { method: string };
    expect(delivered.method).toBe("dashboard:update");
  });

  it("does not log a parse error for notifications (regression guard)", async () => {
    const client = new RPC2Client("/api/rpc2", { autoConnect: false });
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    client.setEventListeners({ onMessage: () => {} });

    client.connect();
    const ws = MockWebSocket.lastInstance!;
    ws.open();

    ws.trigger({ jsonrpc: "2.0", method: "dashboard:update", params: {} });

    // notification 不应触发 "解析 WebSocket 消息失败" 的 console.error。
    const parseErrors = consoleSpy.mock.calls.filter((args) =>
      String(args[0] ?? "").includes("解析 WebSocket 消息失败"),
    );
    expect(parseErrors).toHaveLength(0);
    consoleSpy.mockRestore();
  });

  it("still handles normal request/response frames after the notification branch", async () => {
    const client = new RPC2Client("/api/rpc2", { autoConnect: false });
    const onMessage = vi.fn();
    client.setEventListeners({ onMessage });

    client.connect();
    const ws = MockWebSocket.lastInstance!;
    ws.open();

    // 先发一个 notification。
    ws.trigger({ jsonrpc: "2.0", method: "dashboard:update", params: {} });
    // 再发一个带 id 的成功响应（正常的 request/response 帧）。
    ws.trigger({ jsonrpc: "2.0", id: 1, result: { ok: true } });

    // onMessage 对两帧都应被调用。
    expect(onMessage).toHaveBeenCalledTimes(2);
  });
});

describe("RPC2Client connection lifecycle", () => {
  let originalWebSocket: typeof globalThis.WebSocket;

  beforeEach(() => {
    vi.useFakeTimers();
    originalWebSocket = globalThis.WebSocket;
    MockWebSocket.lastInstance = null;
    MockWebSocket.instances = [];
    (globalThis as unknown as { WebSocket: typeof MockWebSocket }).WebSocket = MockWebSocket;
  });

  afterEach(() => {
    globalThis.WebSocket = originalWebSocket;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("closes a timed-out socket and ignores all of its later events", async () => {
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      autoReconnect: false,
      enableHeartbeat: false,
    });
    const firstConnect = client.connect();
    const firstFailure = expect(firstConnect).rejects.toThrow("WebSocket 连接超时");
    const staleSocket = MockWebSocket.lastInstance!;

    await vi.advanceTimersByTimeAsync(10000);
    await firstFailure;
    expect(staleSocket.close).toHaveBeenCalledTimes(1);
    expect(client.state).toBe(RPC2ConnectionState.ERROR);

    const secondConnect = client.connect();
    const currentSocket = MockWebSocket.lastInstance!;
    expect(currentSocket).not.toBe(staleSocket);

    staleSocket.open();
    staleSocket.closeFromServer(1006, "late close");
    expect(client.state).toBe(RPC2ConnectionState.CONNECTING);

    currentSocket.open();
    await secondConnect;
    expect(client.state).toBe(RPC2ConnectionState.CONNECTED);

    const response = client.callViaWebSocket<undefined, { ok: boolean }>("dashboard.get");
    staleSocket.closeFromServer(1006, "later close");
    staleSocket.trigger({ jsonrpc: "2.0", id: 1, result: { ok: false } });
    currentSocket.trigger({ jsonrpc: "2.0", id: 1, result: { ok: true } });

    await expect(response).resolves.toEqual({ ok: true });
    expect(client.state).toBe(RPC2ConnectionState.CONNECTED);
  });

  it("cancels an in-progress connect without allowing a late open to revive it", async () => {
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      autoReconnect: false,
      enableHeartbeat: false,
    });
    const connect = client.connect();
    const cancellation = expect(connect).rejects.toThrow("连接已断开");
    const socket = MockWebSocket.lastInstance!;

    client.disconnect();
    socket.open();

    await cancellation;
    expect(socket.close).toHaveBeenCalledTimes(1);
    expect(client.state).toBe(RPC2ConnectionState.DISCONNECTED);
  });

  it("starts a fresh connection when a call arrives after a connection error", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "fallback" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: true,
      autoReconnect: false,
      enableHeartbeat: false,
    });

    expect(MockWebSocket.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10000);
    expect(client.state).toBe(RPC2ConnectionState.ERROR);

    const call = client.call("dashboard.get");
    expect(MockWebSocket.instances).toHaveLength(2);
    MockWebSocket.lastInstance!.open();

    await expect(call).resolves.toBe("fallback");
    expect(client.state).toBe(RPC2ConnectionState.CONNECTED);
  });
});

describe("RPC2Client HTTP fallback", () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("applies the default deadline to single and batch requests", async () => {
    const signal = new AbortController().signal;
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(signal);
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "single" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ jsonrpc: "2.0", id: 2, result: "batch" }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ) as unknown as typeof globalThis.fetch;
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      requestTimeout: 4321,
    });

    await expect(client.callViaHTTP("single.get")).resolves.toBe("single");
    await expect(client.batchCall([{ method: "batch.get" }])).resolves.toEqual(["batch"]);

    expect(timeout).toHaveBeenNthCalledWith(1, 4321);
    expect(timeout).toHaveBeenNthCalledWith(2, 4321);
    for (const [, init] of vi.mocked(globalThis.fetch).mock.calls) {
      expect(init?.signal).toBe(signal);
    }
  });

  it("uses the unified ApiError and unauthorized event for an expired session", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ message: "session expired" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof globalThis.fetch;
    const unauthorized = vi.fn();
    window.addEventListener("wait:unauthorized", unauthorized);
    const client = new RPC2Client("/api/rpc2", { autoConnect: false });

    await expect(client.callViaHTTP("admin.get")).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
    } satisfies Partial<ApiError>);
    expect(unauthorized).toHaveBeenCalledTimes(1);
    window.removeEventListener("wait:unauthorized", unauthorized);
  });

  it("attaches X-CSRF-Token cookie and Content-Type on HTTP POST /api/rpc2 single and batch calls", async () => {
    document.cookie = "csrf_token=rpc-csrf-token-123; path=/";
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "ok" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ jsonrpc: "2.0", id: 2, result: "batch-ok" }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ) as unknown as typeof globalThis.fetch;
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      headers: { "X-Custom": "1" },
    });

    await expect(client.callViaHTTP("common:getNodes")).resolves.toBe("ok");
    await expect(client.batchCall([{ method: "common:getNodes" }])).resolves.toEqual(["batch-ok"]);

    for (const [, init] of vi.mocked(globalThis.fetch).mock.calls) {
      const headers = new Headers(init?.headers);
      expect(headers.get("X-CSRF-Token")).toBe("rpc-csrf-token-123");
      expect(headers.get("Content-Type")).toBe("application/json");
      expect(headers.get("X-Custom")).toBe("1");
    }
    document.cookie = "csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
  });

  it("preserves the unified forbidden response status", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ message: "forbidden" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof globalThis.fetch;
    const client = new RPC2Client("/api/rpc2", { autoConnect: false });

    await expect(client.batchCall([{ method: "admin.get" }], { timeout: 1234 })).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
    } satisfies Partial<ApiError>);
  });
});

// 幂等语义与心跳存活判定（review-2026-10-25 N10/N11）。

describe("RPC2Client call replay policy", () => {
  let originalWebSocket: typeof globalThis.WebSocket;

  beforeEach(() => {
    originalWebSocket = globalThis.WebSocket;
    MockWebSocket.lastInstance = null;
    MockWebSocket.instances = [];
    (globalThis as unknown as { WebSocket: typeof MockWebSocket }).WebSocket = MockWebSocket;
  });

  afterEach(() => {
    globalThis.WebSocket = originalWebSocket;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function connectedClient(requestTimeout: number) {
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      autoReconnect: false,
      enableHeartbeat: false,
      requestTimeout,
    });
    const connecting = client.connect();
    const ws = MockWebSocket.lastInstance!;
    ws.open();
    await connecting;
    return { client, ws };
  }

  it("does not replay a non-idempotent call over HTTP after a WS timeout", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { client } = await connectedClient(100);

    const pending = client.call("write.create");
    const rejected = expect(pending).rejects.toThrow("请求超时");
    await vi.advanceTimersByTimeAsync(200);
    await rejected;
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("falls back to HTTP for idempotent reads after a WS timeout", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "ok" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const { client } = await connectedClient(100);

    const pending = client.call("common:getNodes", undefined, { idempotent: true });
    await vi.advanceTimersByTimeAsync(200);
    await expect(pending).resolves.toBe("ok");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

describe("RPC2Client heartbeat liveness", () => {
  let originalWebSocket: typeof globalThis.WebSocket;

  beforeEach(() => {
    originalWebSocket = globalThis.WebSocket;
    MockWebSocket.lastInstance = null;
    MockWebSocket.instances = [];
    (globalThis as unknown as { WebSocket: typeof MockWebSocket }).WebSocket = MockWebSocket;
  });

  afterEach(() => {
    globalThis.WebSocket = originalWebSocket;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function openClient() {
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      autoReconnect: false,
      enableHeartbeat: true,
      heartbeatInterval: 1000,
    });
    const connecting = client.connect();
    const ws = MockWebSocket.lastInstance!;
    ws.open();
    await connecting;
    return { client, ws };
  }

  it("closes a half-open connection after three silent intervals", async () => {
    vi.useFakeTimers();
    const { ws } = await openClient();
    // 完全没有入站帧：静默超过 3 个周期后的第一跳应主动以 4000 关闭。
    await vi.advanceTimersByTimeAsync(4500);
    expect(ws.close).toHaveBeenCalledWith(4000, "heartbeat timeout");
  });

  it("stays connected while inbound frames keep arriving", async () => {
    vi.useFakeTimers();
    const { ws } = await openClient();
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(1000);
      ws.trigger({ jsonrpc: "2.0", method: "dashboard:update", params: {} });
    }
    expect(ws.close).not.toHaveBeenCalled();
  });

  // review-2026-11-30 P1-11: heartbeat sends hb-* id and pong replies refresh liveness.
  it("sends rpc.ping with hb-* id and treats pong replies as proof of liveness", async () => {
    vi.useFakeTimers();
    const onDisconnect = vi.fn();
    const { client, ws } = await openClient();
    client.setEventListeners({ onDisconnect });

    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(1000);
      const lastSent = JSON.parse(ws.send.mock.calls.at(-1)![0]) as {
        jsonrpc: string;
        method: string;
        id?: string;
      };
      expect(lastSent.jsonrpc).toBe("2.0");
      expect(lastSent.method).toBe("rpc.ping");
      expect(lastSent.id).toMatch(/^hb-\d+$/);
      ws.trigger({ jsonrpc: "2.0", result: "pong", id: lastSent.id });
    }

    expect(ws.close).not.toHaveBeenCalled();
    expect(onDisconnect).not.toHaveBeenCalled();
    expect(client.state).toBe(RPC2ConnectionState.CONNECTED);
  });

  // review-2026-11-30 P1-11: true half-open timeout must retire socket, fail pending calls,
  // fire onDisconnect(4000), and trigger reconnect even if ws.close() never emits onclose.
  it("immediately disconnects, rejects pending requests, and reconnects on a blackholed socket", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const onDisconnect = vi.fn();
    const onReconnecting = vi.fn();
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      autoReconnect: true,
      reconnectInterval: 2000,
      maxReconnectAttempts: 3,
      enableHeartbeat: true,
      heartbeatInterval: 1000,
    });
    client.setEventListeners({ onDisconnect, onReconnecting });

    const connecting = client.connect();
    const deadSocket = MockWebSocket.lastInstance!;
    deadSocket.open();
    await connecting;

    const pending = client.callViaWebSocket("dashboard.get");
    const pendingRejected = expect(pending).rejects.toThrow("heartbeat timeout");

    // Advance past 3 silent intervals; MockWebSocket.close does NOT fire onclose (blackholed socket).
    await vi.advanceTimersByTimeAsync(4100);
    await pendingRejected;

    expect(deadSocket.close).toHaveBeenCalledWith(4000, "heartbeat timeout");
    expect(onDisconnect).toHaveBeenCalledTimes(1);
    expect(onDisconnect).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 4000,
        reason: "heartbeat timeout",
        wasClean: false,
        retrySuppressed: false,
      }),
    );
    expect(onReconnecting).toHaveBeenCalledWith(1);
    expect(client.state).toBe(RPC2ConnectionState.RECONNECTING);

    // Late onclose from retired dead socket must be ignored.
    deadSocket.closeFromServer(1006, "late close");
    expect(onDisconnect).toHaveBeenCalledTimes(1);

    // Reconnect timer fires and opens a new socket.
    await vi.advanceTimersByTimeAsync(2000);
    expect(MockWebSocket.instances).toHaveLength(2);
    const freshSocket = MockWebSocket.lastInstance!;
    expect(freshSocket).not.toBe(deadSocket);
    freshSocket.open();
    expect(client.state).toBe(RPC2ConnectionState.CONNECTED);
  });
});

// review-2026-11-30 P1-12: reconnect retry loop, exponential backoff, and retrySuppressed enforcement.
describe("RPC2Client reconnect and retrySuppressed policy", () => {
  let originalWebSocket: typeof globalThis.WebSocket;

  beforeEach(() => {
    vi.useFakeTimers();
    originalWebSocket = globalThis.WebSocket;
    MockWebSocket.lastInstance = null;
    MockWebSocket.instances = [];
    (globalThis as unknown as { WebSocket: typeof MockWebSocket }).WebSocket = MockWebSocket;
  });

  afterEach(() => {
    globalThis.WebSocket = originalWebSocket;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("retries up to maxReconnectAttempts with capped exponential backoff and no duplicate onError", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const onError = vi.fn();
    const onReconnecting = vi.fn();
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      autoReconnect: true,
      reconnectInterval: 10000,
      maxReconnectAttempts: 3,
      enableHeartbeat: false,
    });
    client.setEventListeners({ onError, onReconnecting });

    const connecting = client.connect();
    const initial = MockWebSocket.lastInstance!;
    initial.open();
    await connecting;

    // Abnormal close triggers attempt 1 (delay 10000ms)
    initial.closeFromServer(1006, "network drop");
    expect(onReconnecting).toHaveBeenNthCalledWith(1, 1);
    expect(onError).toHaveBeenCalledTimes(0);

    // Not yet triggered at 9999ms
    await vi.advanceTimersByTimeAsync(9999);
    expect(MockWebSocket.instances).toHaveLength(1);

    // Attempt 1 fires at 10000ms and fails
    await vi.advanceTimersByTimeAsync(1);
    expect(MockWebSocket.instances).toHaveLength(2);
    MockWebSocket.lastInstance!.failConnect();
    await Promise.resolve();
    await Promise.resolve();

    // connect() reports onError once (no duplicate from attemptReconnect), schedules attempt 2 (20000ms)
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onReconnecting).toHaveBeenNthCalledWith(2, 2);

    await vi.advanceTimersByTimeAsync(19999);
    expect(MockWebSocket.instances).toHaveLength(2);

    // Attempt 2 fires at 20000ms and fails -> schedules attempt 3 capped at 30000ms (not 40000ms)
    await vi.advanceTimersByTimeAsync(1);
    expect(MockWebSocket.instances).toHaveLength(3);
    MockWebSocket.lastInstance!.failConnect();
    await Promise.resolve();
    await Promise.resolve();

    expect(onError).toHaveBeenCalledTimes(2);
    expect(onReconnecting).toHaveBeenNthCalledWith(3, 3);

    await vi.advanceTimersByTimeAsync(29999);
    expect(MockWebSocket.instances).toHaveLength(3);

    // Attempt 3 fires at 30000ms and fails -> stops (maxReconnectAttempts reached)
    await vi.advanceTimersByTimeAsync(1);
    expect(MockWebSocket.instances).toHaveLength(4);
    MockWebSocket.lastInstance!.failConnect();
    await Promise.resolve();
    await Promise.resolve();

    expect(onError).toHaveBeenCalledTimes(3);
    expect(onReconnecting).toHaveBeenCalledTimes(3);

    // No further reconnect attempts scheduled
    await vi.advanceTimersByTimeAsync(60000);
    expect(MockWebSocket.instances).toHaveLength(4);
  });

  it("enforces retrySuppressed on 1008/4001 close and prevents call() from auto-reconnecting", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "http-ok" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const onDisconnect = vi.fn();
    const onReconnecting = vi.fn();
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: true,
      autoReconnect: true,
      reconnectInterval: 1000,
      maxReconnectAttempts: 3,
      enableHeartbeat: false,
    });
    client.setEventListeners({ onDisconnect, onReconnecting });

    expect(MockWebSocket.instances).toHaveLength(1);
    const ws = MockWebSocket.lastInstance!;
    ws.open();

    // Policy rejection (1008) sets retrySuppressed = true and shouldReconnect = false
    ws.closeFromServer(1008, "origin rejected");
    expect(onDisconnect).toHaveBeenCalledWith(
      expect.objectContaining({ code: 1008, retrySuppressed: true }),
    );
    expect(onReconnecting).not.toHaveBeenCalled();

    // Advancing timers must not attempt reconnect
    await vi.advanceTimersByTimeAsync(10000);
    expect(MockWebSocket.instances).toHaveLength(1);

    // Subsequent call() must NOT trigger autoConnect(); it should use HTTP only
    await expect(client.call("common:getNodes")).resolves.toBe("http-ok");
    expect(MockWebSocket.instances).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Explicit connect() restores shouldReconnect
    const reconnect = client.connect();
    expect(MockWebSocket.instances).toHaveLength(2);
    MockWebSocket.lastInstance!.open();
    await reconnect;
    expect(client.state).toBe(RPC2ConnectionState.CONNECTED);
  });

  it("reconnects on 1001 Going Away and keeps retrying past 5 attempts by default with ±25% jitter", async () => {
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.0); // 0.75x lower jitter bound
    const onReconnecting = vi.fn();
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      autoReconnect: true,
      reconnectInterval: 3000,
      enableHeartbeat: false,
    });
    client.setEventListeners({ onReconnecting });

    const connecting = client.connect();
    const initial = MockWebSocket.lastInstance!;
    initial.open();
    await connecting;

    // 1001 Going Away (e.g. proxy reload / server restart) must trigger reconnect
    initial.closeFromServer(1001, "server restarting");
    expect(onReconnecting).toHaveBeenNthCalledWith(1, 1);

    // At 0.75x jitter of 3000ms = 2250ms
    await vi.advanceTimersByTimeAsync(2249);
    expect(MockWebSocket.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(MockWebSocket.instances).toHaveLength(2);

    // Fail 6 consecutive attempts to verify default unlimited retries (beyond old cap of 5)
    randomSpy.mockReturnValue(1.0); // 1.25x upper jitter bound
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      MockWebSocket.lastInstance!.failConnect();
      await Promise.resolve();
      await Promise.resolve();
      expect(onReconnecting).toHaveBeenCalledWith(attempt + 1);
      await vi.advanceTimersByTimeAsync(40000);
    }

    expect(MockWebSocket.instances.length).toBeGreaterThanOrEqual(8);
    MockWebSocket.lastInstance!.open();
    expect(client.state).toBe(RPC2ConnectionState.CONNECTED);
  });

  it("reconnectNow cancels pending backoff and reconnects immediately", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const client = new RPC2Client("/api/rpc2", {
      autoConnect: false,
      autoReconnect: true,
      reconnectInterval: 10000,
      enableHeartbeat: false,
    });
    const connecting = client.connect();
    const initial = MockWebSocket.lastInstance!;
    initial.open();
    await connecting;

    initial.closeFromServer(1006, "offline");
    expect(client.state).toBe(RPC2ConnectionState.RECONNECTING);
    expect(MockWebSocket.instances).toHaveLength(1);

    client.reconnectNow();
    expect(MockWebSocket.instances).toHaveLength(2);
    MockWebSocket.lastInstance!.open();
    expect(client.state).toBe(RPC2ConnectionState.CONNECTED);
  });
});
