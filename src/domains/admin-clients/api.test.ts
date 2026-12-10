import { afterEach, describe, expect, it, vi } from "vitest";

import { editAdminClient, removeAdminClient, resetAdminClientToken } from "./api";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("admin-clients API URL encoding (W-L2)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("encodes uuid path segments with encodeURIComponent", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ status: "success" }))
      .mockResolvedValueOnce(jsonResponse({ token: "tok-1" }))
      .mockResolvedValueOnce(jsonResponse({ status: "success" }));

    const trickyUuid = "node/../../admin?x=1#y";
    const encoded = encodeURIComponent(trickyUuid);

    await removeAdminClient(trickyUuid);
    await resetAdminClientToken(trickyUuid);
    await editAdminClient(trickyUuid, { name: "renamed" });

    expect(fetchMock).toHaveBeenNthCalledWith(1, `/api/admin/client/${encoded}/remove`, expect.objectContaining({ method: "POST" }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, `/api/admin/client/${encoded}/token/reset`, expect.objectContaining({ method: "POST" }));
    expect(fetchMock).toHaveBeenNthCalledWith(3, `/api/admin/client/${encoded}/edit`, expect.objectContaining({ method: "POST" }));
  });
});
