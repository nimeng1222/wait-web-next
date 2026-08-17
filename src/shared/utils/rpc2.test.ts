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
