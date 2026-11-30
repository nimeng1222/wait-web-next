import { useUITheme, type UITheme } from "@/app/providers/ThemeProvider";
import { useLang } from "@/shared/i18n/LangProvider";
import { cn } from "@/shared/utils/cn";

type ThemeOption = {
  id: UITheme;
  labelKey: string;
  swatchBg: string;
  swatchDot: string;
};

const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    id: "obsidian",
    labelKey: "theme.preset.obsidian.short",
    swatchBg: "#090b10",
    swatchDot: "#3b82f6",
  },
  {
    id: "paper",
    labelKey: "theme.preset.paper.short",
    swatchBg: "#f6f5f1",
    swatchDot: "#2563eb",
  },
  {
    id: "radar",
    labelKey: "theme.preset.radar.short",
    swatchBg: "#05090d",
    swatchDot: "#06b6d4",
  },
] as const;

type ThemeSwitcherProps = {
  compact?: boolean;
  className?: string;
};

export function ThemeSwitcher({ compact = false, className }: ThemeSwitcherProps) {
  const { theme, setTheme } = useUITheme();
  const { t } = useLang();

  return (
    <div
      role="group"
      aria-label={t("publicLayout.toggleTheme")}
      className={cn(
        "inline-flex items-center rounded-lg border border-border bg-secondary/70 p-0.5",
        className,
      )}
    >
      {THEME_OPTIONS.map((option) => {
        const active = theme === option.id;
        const label = t(option.labelKey);
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => setTheme(option.id)}
            aria-pressed={active}
            aria-label={label}
            title={label}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-card text-foreground shadow-xs ring-1 ring-border/80"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span
              className="relative inline-flex h-3 w-3 shrink-0 items-center justify-center rounded-full border border-black/20 dark:border-white/20"
              style={{ backgroundColor: option.swatchBg }}
              aria-hidden="true"
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: option.swatchDot }}
              />
            </span>
            <span className={cn(compact ? "hidden md:inline" : "hidden sm:inline")}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
