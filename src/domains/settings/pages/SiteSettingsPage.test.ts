import { describe, expect, it } from "vitest";

import { buildShareLink } from "./SiteSettingsPage";

describe("buildShareLink URL encoding (W-M3)", () => {
  it("encodes special characters in temporary share tokens", () => {
    const link = buildShareLink("tok+en/with=chars&evil=1");
    expect(link).toBe(`${window.location.origin}/?temp_key=tok%2Ben%2Fwith%3Dchars%26evil%3D1`);
  });

  it("returns empty string for blank token", () => {
    expect(buildShareLink("")).toBe("");
  });
});
