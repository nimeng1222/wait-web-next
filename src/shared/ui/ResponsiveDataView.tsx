import type { ReactNode } from "react";

import { cn } from "@/shared/utils/cn";
import { useMediaQuery } from "@/shared/utils/useMediaQuery";

const desktopMediaQueries = {
  md: "(min-width: 768px)",
  lg: "(min-width: 1024px)",
} as const;

export function ResponsiveDataView({
  mobile,
  desktop,
  breakpoint = "md",
  mobileClassName,
  desktopClassName,
}: {
  mobile: ReactNode;
  desktop: ReactNode;
  breakpoint?: keyof typeof desktopMediaQueries;
  mobileClassName?: string;
  desktopClassName?: string;
}) {
  // review-2026-12-10: mount only the active mobile or desktop subtree via useMediaQuery
  // instead of keeping both DOM trees mounted simultaneously. Defaults to desktop when
  // window.matchMedia is unavailable (SSR / jsdom).
  const isDesktop = useMediaQuery(desktopMediaQueries[breakpoint], true);

  if (isDesktop) {
    return <div className={desktopClassName ? cn(desktopClassName) : undefined}>{desktop}</div>;
  }

  return <div className={mobileClassName ? cn(mobileClassName) : undefined}>{mobile}</div>;
}
