import { afterEach, describe, expect, it } from "vitest";

import { stripTempKeyFromUrl } from "./stripTempKey";

describe("stripTempKeyFromUrl (W-M3)", () => {
  afterEach(() => {
    window.history.replaceState({}, "", "/");
  });

  it("removes temp_key while preserving other query parameters and location.hash", () => {
    window.history.replaceState({}, "", "/instance/abc?foo=1&temp_key=secret-token&bar=2#metrics");

    stripTempKeyFromUrl();

    expect(window.location.pathname).toBe("/instance/abc");
    expect(window.location.search).toBe("?foo=1&bar=2");
    expect(window.location.hash).toBe("#metrics");
  });

  it("strips empty temp_key and preserves hash when no other params exist", () => {
    window.history.replaceState({}, "", "/?temp_key=#section-2");

    stripTempKeyFromUrl();

    expect(window.location.pathname).toBe("/");
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("#section-2");
  });
});
