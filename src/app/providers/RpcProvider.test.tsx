import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RpcProvider } from "./RpcProvider";

const appStateMocks = vi.hoisted(() => ({
  publicInfo: null as null | { private_site: boolean },
  session: { logged_in: false, username: "Guest" },
  sessionLoading: false,
}));

vi.mock("./AppStateProvider", () => ({
  useAppState: () => ({
    publicInfo: appStateMocks.publicInfo,
    publicLoading: false,
    publicError: null,
    session: appStateMocks.session,
    sessionLoading: appStateMocks.sessionLoading,
  }),
}));

class FakeWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: FakeWebSocket[] = [];
  readyState = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  close = vi.fn(() => {
    this.readyState = FakeWebSocket.CLOSED;
  });
  send = vi.fn();
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }
}

describe("RpcProvider fail-closed WebSocket gating (W-L1)", () => {
  const originalWebSocket = globalThis.WebSocket;

  beforeEach(() => {
    FakeWebSocket.instances = [];
    (globalThis as unknown as { WebSocket: typeof FakeWebSocket }).WebSocket = FakeWebSocket;
    appStateMocks.publicInfo = null;
    appStateMocks.session = { logged_in: false, username: "Guest" };
    appStateMocks.sessionLoading = false;
  });

  afterEach(() => {
    globalThis.WebSocket = originalWebSocket;
    vi.restoreAllMocks();
  });

  it("does not open a WebSocket while publicInfo is null (loading or failed)", () => {
    render(
      <RpcProvider>
        <div>child</div>
      </RpcProvider>,
    );
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it("does not open an unauthenticated WebSocket on a private site", () => {
    appStateMocks.publicInfo = { private_site: true };
    appStateMocks.session = { logged_in: false, username: "Guest" };
    render(
      <RpcProvider>
        <div>child</div>
      </RpcProvider>,
    );
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it("opens WebSocket on a public site or once logged into a private site", () => {
    appStateMocks.publicInfo = { private_site: true };
    appStateMocks.session = { logged_in: true, username: "admin" };
    const { unmount } = render(
      <RpcProvider>
        <div>child</div>
      </RpcProvider>,
    );
    expect(FakeWebSocket.instances).toHaveLength(1);
    unmount();
  });
});
