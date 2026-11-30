import { describe, expect, it } from "vitest";
import { sanitizeAppRedirect } from "./navigation";

// review-2026-11-30 P3: unit tests for open-redirect hardening in sanitizeAppRedirect.
describe("sanitizeAppRedirect", () => {
  it("keeps same-origin relative paths with query and hash", () => {
    expect(sanitizeAppRedirect("/admin/settings?tab=site#share")).toBe("/admin/settings?tab=site#share");
  });

  it("rejects external origins, protocol-relative paths, and backslashes", () => {
    expect(sanitizeAppRedirect("https://evil.example/phish")).toBe("/");
    expect(sanitizeAppRedirect("//evil.example/phish")).toBe("/");
    expect(sanitizeAppRedirect("///evil.example/phish")).toBe("/");
    expect(sanitizeAppRedirect("/\\evil.example/phish")).toBe("/");
    expect(sanitizeAppRedirect("\\\\evil.example\\phish")).toBe("/");
    expect(sanitizeAppRedirect("javascript:alert(1)")).toBe("/");
    expect(sanitizeAppRedirect("", "/admin")).toBe("/admin");
  });
});
