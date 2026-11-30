import type { PropsWithChildren } from "react";
import { useEffect } from "react";
import { BrowserRouter } from "react-router";
import { AppStateProvider, useAppState } from "./AppStateProvider";
import { RpcProvider } from "./RpcProvider";
import { ThemeProvider, useUITheme } from "./ThemeProvider";
import { LangProvider } from "@/shared/i18n/LangProvider";

function SiteThemeSync() {
  const { publicInfo } = useAppState();
  const { applySiteDefault } = useUITheme();
  const siteDefaultTheme = publicInfo?.theme_settings?.defaultColorTheme;

  useEffect(() => {
    if (siteDefaultTheme !== undefined) {
      applySiteDefault(siteDefaultTheme);
    }
  }, [applySiteDefault, siteDefaultTheme]);

  return null;
}

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <BrowserRouter>
      <LangProvider>
        <ThemeProvider>
          <AppStateProvider>
            <SiteThemeSync />
            <RpcProvider>
              {children}
            </RpcProvider>
          </AppStateProvider>
        </ThemeProvider>
      </LangProvider>
    </BrowserRouter>
  );
}
