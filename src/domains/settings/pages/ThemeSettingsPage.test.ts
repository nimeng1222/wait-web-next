import { describe, expect, it } from "vitest";

import { themePreviewUrl } from "./ThemeSettingsPage";

describe("themePreviewUrl validation (W-M2)", () => {
  it("accepts safe relative image paths and encodes each segment", () => {
    expect(themePreviewUrl({ short: "obsidian_1", preview: "preview.png" })).toBe("/themes/obsidian_1/preview.png");
    expect(themePreviewUrl({ short: "dark-pro", preview: "assets/cover image.webp" })).toBe(
      "/themes/dark-pro/assets/cover%20image.webp",
    );
    expect(themePreviewUrl({ short: "t1", preview: "thumb.JPG" })).toBe("/themes/t1/thumb.JPG");
    expect(themePreviewUrl({ short: "t1", preview: "thumb.jpeg" })).toBe("/themes/t1/thumb.jpeg");
    expect(themePreviewUrl({ short: "t1", preview: "thumb.svg" })).toBe("/themes/t1/thumb.svg");
    expect(themePreviewUrl({ short: "t1", preview: "thumb.gif" })).toBe("/themes/t1/thumb.gif");
  });

  it("rejects traversal, external URLs, query/fragment, control chars, bad short, and non-image extensions", () => {
    expect(themePreviewUrl({ short: "ok", preview: "" })).toBe("");
    expect(themePreviewUrl({ short: "../evil", preview: "a.png" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "../secret.png" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "/etc/passwd.png" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "a\\b.png" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "https://evil.example/a.png" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "preview.png?x=1" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "preview.png#hash" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "pre\nview.png" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "index.html" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "a//b.png" })).toBe("");
    expect(themePreviewUrl({ short: "ok", preview: "./a.png" })).toBe("");
  });
});
