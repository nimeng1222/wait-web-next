import { describe, expect, it, beforeEach } from "vitest";
import {
  applyUIThemeToDOM,
  DEFAULT_UI_THEME,
  isDarkUITheme,
  LEGACY_THEME_KEY,
  normalizeUITheme,
  readStoredUITheme,
  STORAGE_EXPLICIT_KEY,
  STORAGE_THEME_KEY,
} from "./uiTheme";

describe("uiTheme helpers", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.uiTheme;
    document.documentElement.classList.remove("dark");
  });

  it("normalizes current and legacy theme names", () => {
    expect(normalizeUITheme("obsidian")).toBe("obsidian");
    expect(normalizeUITheme("paper")).toBe("paper");
    expect(normalizeUITheme("radar")).toBe("radar");
    expect(normalizeUITheme("dark")).toBe("obsidian");
    expect(normalizeUITheme("light")).toBe("paper");
    expect(normalizeUITheme("RADAR")).toBe("radar");
    expect(normalizeUITheme("invalid")).toBeNull();
    expect(normalizeUITheme(undefined)).toBeNull();
  });

  it("identifies dark vs light themes accurately", () => {
    expect(isDarkUITheme("obsidian")).toBe(true);
    expect(isDarkUITheme("radar")).toBe(true);
    expect(isDarkUITheme("paper")).toBe(false);
  });

  it("migrates legacy localStorage theme and defaults to obsidian", () => {
    expect(readStoredUITheme()).toEqual({ theme: DEFAULT_UI_THEME, explicit: false });

    window.localStorage.setItem(LEGACY_THEME_KEY, "light");
    expect(readStoredUITheme()).toEqual({ theme: "paper", explicit: true });

    window.localStorage.setItem(STORAGE_THEME_KEY, "radar");
    window.localStorage.setItem(STORAGE_EXPLICIT_KEY, "1");
    expect(readStoredUITheme()).toEqual({ theme: "radar", explicit: true });
  });

  it("syncs dataset, dark class, and colorScheme on DOM", () => {
    applyUIThemeToDOM("radar");
    expect(document.documentElement.dataset.uiTheme).toBe("radar");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");

    applyUIThemeToDOM("paper");
    expect(document.documentElement.dataset.uiTheme).toBe("paper");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe("light");
  });
});
