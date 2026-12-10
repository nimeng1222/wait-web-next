import { describe, it, expect } from "vitest";

import {
  buildDisconnectMessage,
  isNotificationFrame,
  isRecord,
  isValidJSONRPCError,
  isValidJSONRPCId,
  parseJSONRPCBatchResponse,
  parseJSONRPCResponse,
  shouldSuppressReconnectForCloseCode,
} from "./rpc2";

// review-2026-07-26
//
// 这些用例是从 src/shared/utils/rpc2.test.js 移植过来的。原文件有两个问题：
//  1. 它在测试文件里**照抄了一份 parseJSONRPCResponse 等实现**再测那份副本 ——
//     真实代码写错了它照样绿；
//  2. vitest.config.ts 里 exclude 了 'src/**/*.test.js'，CI 从来没跑过它。
// 现在直接 import rpc2.ts 的真身来测。

describe("isRecord", () => {
  it("accepts plain objects and rejects everything else", () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord(null)).toBe(false);
    expect(isRecord(undefined)).toBe(false);
    expect(isRecord(42)).toBe(false);
    expect(isRecord("x")).toBe(false);
  });
});

describe("isValidJSONRPCId", () => {
  it("accepts string, finite number and null", () => {
    expect(isValidJSONRPCId("abc")).toBe(true);
    expect(isValidJSONRPCId(1)).toBe(true);
    expect(isValidJSONRPCId(0)).toBe(true);
    expect(isValidJSONRPCId(null)).toBe(true);
  });

  it("rejects NaN, Infinity, objects and undefined", () => {
    expect(isValidJSONRPCId(NaN)).toBe(false);
    expect(isValidJSONRPCId(Infinity)).toBe(false);
    expect(isValidJSONRPCId({})).toBe(false);
    expect(isValidJSONRPCId(undefined)).toBe(false);
  });
});

describe("isValidJSONRPCError", () => {
  it("requires a numeric code and a string message", () => {
    expect(isValidJSONRPCError({ code: -32600, message: "Invalid Request" })).toBe(true);
    expect(isValidJSONRPCError({ code: "-32600", message: "x" })).toBe(false);
    expect(isValidJSONRPCError({ code: 1 })).toBe(false);
    expect(isValidJSONRPCError(null)).toBe(false);
  });
});

describe("parseJSONRPCResponse", () => {
  it("accepts a success envelope", () => {
    const parsed = parseJSONRPCResponse({ jsonrpc: "2.0", id: 1, result: { ok: true } });
    expect(parsed.id).toBe(1);
    expect("result" in parsed).toBe(true);
  });

  it("accepts an error envelope", () => {
    const parsed = parseJSONRPCResponse({
      jsonrpc: "2.0",
      id: "req-1",
      error: { code: -32601, message: "Method not found" },
    });
    expect("error" in parsed).toBe(true);
  });

  it("accepts a null id (protocol allows it for errors)", () => {
    const parsed = parseJSONRPCResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    expect(parsed.id).toBeNull();
  });

  it("rejects a wrong or missing jsonrpc version", () => {
    expect(() => parseJSONRPCResponse({ id: 1, result: 1 })).toThrow(/envelope/);
    expect(() => parseJSONRPCResponse({ jsonrpc: "1.0", id: 1, result: 1 })).toThrow(/envelope/);
  });

  it("rejects a missing or invalid id", () => {
    expect(() => parseJSONRPCResponse({ jsonrpc: "2.0", result: 1 })).toThrow(/envelope/);
    expect(() => parseJSONRPCResponse({ jsonrpc: "2.0", id: {}, result: 1 })).toThrow(/envelope/);
  });

  it("rejects an envelope carrying both result and error, or neither", () => {
    expect(() =>
      parseJSONRPCResponse({ jsonrpc: "2.0", id: 1, result: 1, error: { code: 1, message: "x" } }),
    ).toThrow(/payload/);
    expect(() => parseJSONRPCResponse({ jsonrpc: "2.0", id: 1 })).toThrow(/payload/);
  });

  it("rejects a malformed error payload", () => {
    expect(() => parseJSONRPCResponse({ jsonrpc: "2.0", id: 1, error: { code: "x" } })).toThrow(/error payload/);
  });

  // result: undefined 必须仍算作"带 result"，否则合法的 void 响应会被当成协议错误。
  it("treats an explicit undefined result as present", () => {
    const parsed = parseJSONRPCResponse({ jsonrpc: "2.0", id: 1, result: undefined });
    expect(parsed.id).toBe(1);
  });

  it("rejects non-objects outright", () => {
    for (const bad of [null, undefined, 1, "x", []]) {
      expect(() => parseJSONRPCResponse(bad)).toThrow();
    }
  });
});

describe("isNotificationFrame", () => {
  it("recognises server pushes (method, no id)", () => {
    expect(isNotificationFrame({ jsonrpc: "2.0", method: "dashboard:update", params: {} })).toBe(true);
  });

  it("rejects frames without a string method or with the wrong version", () => {
    expect(isNotificationFrame({ jsonrpc: "2.0", id: 1, result: 1 })).toBe(false);
    expect(isNotificationFrame({ jsonrpc: "1.0", method: "x" })).toBe(false);
    expect(isNotificationFrame({ method: 42 })).toBe(false);
    expect(isNotificationFrame(null)).toBe(false);
  });
});

describe("parseJSONRPCBatchResponse", () => {
  it("validates every entry of the array", () => {
    const parsed = parseJSONRPCBatchResponse([
      { jsonrpc: "2.0", id: 1, result: "a" },
      { jsonrpc: "2.0", id: 2, error: { code: -1, message: "boom" } },
    ]);
    expect(parsed).toHaveLength(2);
  });

  it("rejects non-array payloads", () => {
    expect(() => parseJSONRPCBatchResponse({})).toThrow(/batch/);
    expect(() => parseJSONRPCBatchResponse(null)).toThrow(/batch/);
  });

  it("propagates a bad entry rather than silently dropping it", () => {
    expect(() => parseJSONRPCBatchResponse([{ jsonrpc: "2.0", id: 1, result: 1 }, { nope: true }])).toThrow();
  });
});

describe("shouldSuppressReconnectForCloseCode", () => {
  it("suppresses reconnect for deliberate closes", () => {
    for (const code of [1000, 1008, 4001, 4500, 4999]) {
      expect(shouldSuppressReconnectForCloseCode(code)).toBe(true);
    }
  });

  it("reconnects for transient and unexpected closes including 1001 Going Away", () => {
    for (const code of [1001, 1006, 1011, 1012, 4000, 5000, 0]) {
      expect(shouldSuppressReconnectForCloseCode(code)).toBe(false);
    }
  });
});

describe("buildDisconnectMessage", () => {
  it("prefers the server-supplied reason", () => {
    expect(buildDisconnectMessage(1000, "bye")).toBe("bye");
    expect(buildDisconnectMessage(1011, "  boom  ")).toBe("boom");
  });

  // review-2026-07-27 low
  //
  // 这两条原来只断言 toBeTruthy() / 已 trim —— 把整个函数换成 `return "GUTTED"`
  // 都能通过。断言"非空"锁不住任何行为：任何非空常量都满足它。
  // 现在断言每个 close code 各自映射到**互不相同、且能认出来的**文案。
  it("falls back to a distinct, code-specific default when the reason is blank", () => {
    const defaults = new Map<number, string>();
    for (const code of [1000, 1001, 1008, 1011]) {
      const message = buildDisconnectMessage(code, "   ");
      expect(message.trim()).toBe(message);
      expect(message).toContain("WebSocket");
      defaults.set(code, message);
    }
    // 四个 code 的默认文案必须互不相同，否则用户看到的提示区分不出发生了什么。
    expect(new Set(defaults.values()).size).toBe(4);
    // 抽查两条有语义的：策略拒绝与服务端内部错误必须带上 code，便于排查。
    expect(defaults.get(1008)).toContain("1008");
    expect(defaults.get(1011)).toContain("1011");
    // 正常关闭不该被写成错误。
    expect(defaults.get(1000)).not.toContain("错误");
  });

  it("names the actual code for unknown close codes", () => {
    // 4001-4999 是服务端自定义的拒绝区间，与其它未知 code 的文案必须不同。
    const appReject = buildDisconnectMessage(4321);
    const unknown = buildDisconnectMessage(9999);
    expect(appReject).toContain("4321");
    expect(unknown).toContain("9999");
    expect(appReject).not.toBe(unknown);
    expect(appReject).toContain("拒绝");
    expect(unknown).not.toContain("拒绝");
  });

  // 空白 reason 必须落回默认文案，而不是被当成"服务端给了理由"。
  it("treats a blank or non-string reason as absent", () => {
    const fallback = buildDisconnectMessage(1000);
    for (const reason of ["", "   ", "\t\n", undefined]) {
      expect(buildDisconnectMessage(1000, reason)).toBe(fallback);
    }
  });
});
