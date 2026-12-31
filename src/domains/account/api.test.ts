import { afterEach, describe, expect, it, vi } from "vitest";

import { generateTwoFactorQr } from "./api";

describe("account API (W-M2)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.cookie = "csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
  });

  it("uses POST /api/admin/2fa/generate with X-CSRF-Token header", async () => {
    document.cookie = "csrf_token=csrf-2fa-token; path=/";
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:qr");
    // jsdom 31's Blob lacks stream(), which Node's Response needs; raw bytes keep
    // the response body valid while still exercising response.blob().
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
        status: 200,
        headers: { "Content-Type": "image/png" },
      }),
    );

    await expect(generateTwoFactorQr()).resolves.toBe("blob:qr");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/2fa/generate",
      expect.objectContaining({ method: "POST" }),
    );
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get("X-CSRF-Token")).toBe("csrf-2fa-token");
  });
});
