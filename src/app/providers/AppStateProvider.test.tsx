import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppStateProvider, useAppState } from "./AppStateProvider";

const publicInfo = {
  allow_cors: false,
  custom_body: "",
  custom_head: "",
  description: "desc",
  disable_password_login: false,
  oauth_provider: "github",
  oauth_enable: false,
  ping_record_preserve_time: 24,
  private_site: false,
  record_enabled: true,
  record_preserve_time: 720,
  sitename: "wait",
  theme: "default",
  theme_settings: {},
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function Harness() {
  const { logout, session } = useAppState();
  const [error, setError] = useState("");
  return (
    <div>
      <span>{session.username}</span>
      <button type="button" onClick={() => void logout().catch((cause: Error) => setError(cause.message))}>
        logout
      </button>
      <span>{error}</span>
    </div>
  );
}

describe("AppStateProvider logout", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/public") return jsonResponse({ status: "success", data: publicInfo });
      if (url === "/api/me") return jsonResponse({ logged_in: true, username: "admin" });
      if (url === "/api/logout") return jsonResponse({ message: "logout service unavailable" }, 500);
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("propagates server-side logout failures after refreshing session state", async () => {
    render(
      <AppStateProvider>
        <Harness />
      </AppStateProvider>,
    );
    await waitFor(() => expect(screen.getByText("admin")).toBeVisible());

    fireEvent.click(screen.getByRole("button", { name: "logout" }));

    await waitFor(() => expect(screen.getByText("logout service unavailable")).toBeVisible());
    expect(screen.getByText("admin")).toBeVisible();
  });
});
