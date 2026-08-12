import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requestEnvelope: vi.fn() }));

vi.mock("@/shared/utils/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/utils/http")>();
  return { ...actual, requestEnvelope: mocks.requestEnvelope };
});

import { fetchPublicIncidentSummary } from "./api";

afterEach(() => {
  mocks.requestEnvelope.mockReset();
});

describe("home public incident summary API", () => {
  it("parses the aggregate response without resource details", async () => {
    mocks.requestEnvelope.mockImplementation(async (_path: string, _init: RequestInit, validator: (value: unknown) => unknown) => ({
      status: "success",
      data: validator({ open: 2, critical: 1, warning: 1, info: 0, last_resolved_at: "2026-08-13T00:00:00Z" }),
    }));

    await expect(fetchPublicIncidentSummary()).resolves.toEqual({
      open: 2,
      critical: 1,
      warning: 1,
      info: 0,
      last_resolved_at: "2026-08-13T00:00:00Z",
    });
    expect(mocks.requestEnvelope).toHaveBeenCalledWith("/api/public/incidents/summary", {}, expect.any(Function));
  });

  it("rejects malformed aggregate counts", async () => {
    mocks.requestEnvelope.mockImplementation(async (_path: string, _init: RequestInit, validator: (value: unknown) => unknown) => ({
      status: "success",
      data: validator({ open: "2", critical: 1, warning: 1, info: 0, last_resolved_at: null }),
    }));

    await expect(fetchPublicIncidentSummary()).rejects.toThrow();
  });
});
