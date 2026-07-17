import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { RPC2Client } from "./rpc2";

// rpc2.ts 的推送测试：验证服务端 notification（无 id，有 method）能正确穿透 onMessage，
// 且不会因 parseJSONRPCResponse 的严格校验（要求 id）而被当成解析错误丢弃。
//
// 通过 mock globalThis.WebSocket 拿到一个可控的假连接，测试用 trigger() 模拟服务端发帧。

class MockWebSocket {
  static lastInstance: MockWebSocket | null = null;
  readyState = 0; // CONNECTING
  close = vi.fn(() => {});
  send = vi.fn((_data: string) => {});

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
    this.readyState = 1;
    for (const cb of [...this.listeners.open]) {
      cb(new Event("open"));
    }
  }
}

describe("RPC2Client notification handling", () => {
  let originalWebSocket: typeof globalThis.WebSocket;

  beforeEach(() => {
    originalWebSocket = globalThis.WebSocket;
    MockWebSocket.lastInstance = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).WebSocket = MockWebSocket;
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
