import { afterEach, describe, expect, it, vi } from "vitest";

import { generateTemporaryShareToken, revokeTemporaryShareToken } from "./api";

function envelope(data: unknown) {
  return new Response(JSON.stringify({ status: "success", data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("temporary share token API", () => {
  it("asks the server to generate the credential", async () => {
    const token = "A".repeat(43);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(envelope({
      tempory_share_token: token,
      tempory_share_token_expire_at: 1_800_000_000,
    }));

    await expect(generateTemporaryShareToken(3600)).resolves.toEqual({
      tempory_share_token: token,
      tempory_share_token_expire_at: 1_800_000_000,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/settings/share-token",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ expires_in_seconds: 3600 }) }),
    );
  });

  it("rejects malformed generation responses and uses DELETE for revocation", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(envelope({
        tempory_share_token: 123,
        tempory_share_token_expire_at: 1_800_000_000,
      }))
      .mockResolvedValueOnce(envelope(null));

    await expect(generateTemporaryShareToken(3600)).rejects.toThrow("Expected temporary share token");
    await expect(revokeTemporaryShareToken()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/admin/settings/share-token",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
