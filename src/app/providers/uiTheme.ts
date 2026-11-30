export type UITheme = "obsidian" | "paper" | "radar";

export const UI_THEMES: readonly UITheme[] = ["obsidian", "paper", "radar"] as const;
export const DEFAULT_UI_THEME: UITheme = "obsidian";

export const STORAGE_THEME_KEY = "wait:ui-theme";
export const STORAGE_EXPLICIT_KEY = "wait:ui-theme-explicit";
export const LEGACY_THEME_KEY = "theme";

export function normalizeUITheme(value: unknown): UITheme | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "obsidian" || normalized === "dark") return "obsidian";
  if (normalized === "paper" || normalized === "light") return "paper";
  if (normalized === "radar") return "radar";
  return null;
}

export function isDarkUITheme(theme: UITheme): boolean {
  return theme !== "paper";
}

export function readStoredUITheme(): { theme: UITheme; explicit: boolean } {
  if (typeof window === "undefined") {
    return { theme: DEFAULT_UI_THEME, explicit: false };
  }
  try {
    const stored = normalizeUITheme(window.localStorage.getItem(STORAGE_THEME_KEY));
    const explicit = window.localStorage.getItem(STORAGE_EXPLICIT_KEY) === "1";
    if (stored) {
      return { theme: stored, explicit };
    }
    const legacy = normalizeUITheme(window.localStorage.getItem(LEGACY_THEME_KEY));
    if (legacy) {
      return { theme: legacy, explicit: true };
    }
  } catch {
    // Storage may be unavailable in restricted contexts.
  }
  return { theme: DEFAULT_UI_THEME, explicit: false };
}

export function applyUIThemeToDOM(theme: UITheme) {
  if (typeof document === "undefined") return;
  const dark = isDarkUITheme(theme);
  const root = document.documentElement;
  root.dataset.uiTheme = theme;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  if (document.body) {
    document.body.dataset.uiTheme = theme;
    document.body.classList.toggle("dark", dark);
    document.body.style.colorScheme = dark ? "dark" : "light";
  }
}

/**
 * Synchronous pre-render initializer invoked from main.tsx before createRoot.
 * Keeps theme application 100% CSP-safe (no inline <script> in index.html) with zero FOUC.
 */
export function initUITheme(): UITheme {
  const { theme } = readStoredUITheme();
  applyUIThemeToDOM(theme);
  return theme;
}
