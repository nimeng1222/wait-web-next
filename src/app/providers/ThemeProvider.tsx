import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import {
  applyUIThemeToDOM,
  DEFAULT_UI_THEME,
  isDarkUITheme,
  normalizeUITheme,
  readStoredUITheme,
  STORAGE_EXPLICIT_KEY,
  STORAGE_THEME_KEY,
  type UITheme,
} from "./uiTheme";

export type { UITheme };

type UIThemeContextValue = {
  theme: UITheme;
  isDark: boolean;
  isExplicit: boolean;
  setTheme: (next: UITheme) => void;
  applySiteDefault: (siteTheme: unknown) => void;
};

const UIThemeContext = createContext<UIThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: PropsWithChildren) {
  const [initial] = useState(readStoredUITheme);
  const [theme, setThemeState] = useState<UITheme>(initial.theme);
  const [isExplicit, setIsExplicit] = useState<boolean>(initial.explicit);

  useEffect(() => {
    applyUIThemeToDOM(theme);
  }, [theme]);

  const setTheme = useCallback((next: UITheme) => {
    setThemeState(next);
    setIsExplicit(true);
    applyUIThemeToDOM(next);
    try {
      window.localStorage.setItem(STORAGE_THEME_KEY, next);
      window.localStorage.setItem(STORAGE_EXPLICIT_KEY, "1");
    } catch {
      // Ignore storage write failures.
    }
  }, []);

  const applySiteDefault = useCallback(
    (siteTheme: unknown) => {
      if (isExplicit) return;
      const normalized = normalizeUITheme(siteTheme);
      if (!normalized) return;
      setThemeState(normalized);
      applyUIThemeToDOM(normalized);
      try {
        window.localStorage.setItem(STORAGE_THEME_KEY, normalized);
      } catch {
        // Ignore storage write failures.
      }
    },
    [isExplicit],
  );

  const value = useMemo<UIThemeContextValue>(
    () => ({
      theme,
      isDark: isDarkUITheme(theme),
      isExplicit,
      setTheme,
      applySiteDefault,
    }),
    [theme, isExplicit, setTheme, applySiteDefault],
  );

  return <UIThemeContext.Provider value={value}>{children}</UIThemeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUITheme(): UIThemeContextValue {
  const context = useContext(UIThemeContext);
  if (!context) {
    return {
      theme: DEFAULT_UI_THEME,
      isDark: true,
      isExplicit: false,
      setTheme: () => undefined,
      applySiteDefault: () => undefined,
    };
  }
  return context;
}
