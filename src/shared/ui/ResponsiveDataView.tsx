import type { ReactNode } from "react";

import { cn } from "@/shared/utils/cn";

const mobileVisibility = {
  md: "md:hidden",
  lg: "lg:hidden",
} as const;

const desktopVisibility = {
  md: "hidden md:block",
  lg: "hidden lg:block",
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
  breakpoint?: keyof typeof mobileVisibility;
  mobileClassName?: string;
  desktopClassName?: string;
}) {
  return (
    <>
      <div className={cn(mobileVisibility[breakpoint], mobileClassName)}>{mobile}</div>
      <div className={cn(desktopVisibility[breakpoint], desktopClassName)}>{desktop}</div>
    </>
  );
}
