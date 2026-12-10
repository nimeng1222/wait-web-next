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
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(new Blob(["png-bytes"], { type: "image/png" }), { status: 200 }),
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
