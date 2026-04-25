import type { PropsWithChildren } from "react";
import { useEffect } from "react";
import { BrowserRouter } from "react-router-dom";
import { useTheme } from "next-themes";
import { AppStateProvider } from "./AppStateProvider";
import { RpcProvider } from "./RpcProvider";
import { ThemeProvider } from "./ThemeProvider";
import { LangProvider } from "@/shared/i18n/LangProvider";

function ThemeSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const isDark = resolvedTheme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.body.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    document.body.style.colorScheme = isDark ? "dark" : "light";
  }, [resolvedTheme]);

  return null;
}

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <BrowserRouter>
      <LangProvider>
        <ThemeProvider>
          <ThemeSync />
          <AppStateProvider>
            <RpcProvider>
              {children}
            </RpcProvider>
          </AppStateProvider>
        </ThemeProvider>
      </LangProvider>
    </BrowserRouter>
  );
}
