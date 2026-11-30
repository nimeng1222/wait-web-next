import { memo } from "react";
import { LayoutGrid, List, Search } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";

type ViewMode = "grid" | "table";

type HomeControlsProps = {
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  selectedGroup: string;
  onSelectedGroupChange: (value: string) => void;
  groups: string[];
  viewMode: ViewMode;
  onViewModeChange: (value: ViewMode) => void;
  filteredCount: number;
  totalCount: number;
  onlineCount: number;
  tableSupported?: boolean;
  onTableIntent?: () => void;
};

export const HomeControls = memo(function HomeControls({
  searchTerm,
  onSearchTermChange,
  selectedGroup,
  onSelectedGroupChange,
  groups,
  viewMode,
  onViewModeChange,
  filteredCount,
  totalCount,
  onlineCount,
  tableSupported = true,
  onTableIntent,
}: HomeControlsProps) {
  const { t } = useLang();
  const copy = {
    searchPlaceholder: t("home.controls.search"),
    all: t("home.controls.all"),
    found: `${filteredCount} / ${totalCount}`,
    total: `${filteredCount} / ${totalCount} · ${onlineCount}`,
    grid: t("home.controls.grid"),
    table: t("home.controls.table"),
  };

  return (
    <section className="wm-card flex flex-wrap items-center gap-2.5 rounded-xl border border-border/85 bg-card px-3 py-2.5">
      <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          className="h-8 w-full rounded-lg border border-input bg-background/80 pl-8.5 pr-3 text-xs text-foreground placeholder:text-muted-foreground/80 outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/20 sm:text-sm"
          placeholder={copy.searchPlaceholder}
          value={searchTerm}
          onChange={(event) => onSearchTermChange(event.target.value)}
        />
      </div>

      {groups.length > 0 ? (
        <div className="flex max-w-full flex-wrap items-center gap-1">
          <button
            type="button"
            aria-pressed={selectedGroup === "all"}
            onClick={() => onSelectedGroupChange("all")}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selectedGroup === "all"
                ? "border-primary/30 bg-primary text-primary-foreground"
                : "border-border bg-secondary/60 text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {copy.all}
          </button>
          {groups.map((group) => {
            const active = selectedGroup === group;
            return (
              <button
                key={group}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectedGroupChange(group)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary/30 bg-primary text-primary-foreground"
                    : "border-border bg-secondary/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {group}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="flex w-full items-center justify-between gap-2.5 sm:ml-auto sm:w-auto">
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {searchTerm.trim() ? copy.found : copy.total}
        </span>

        {tableSupported ? (
          <div className="inline-flex items-center rounded-lg border border-border bg-secondary/70 p-0.5">
            <button
              type="button"
              onClick={() => onViewModeChange("grid")}
              aria-pressed={viewMode === "grid"}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-all",
                viewMode === "grid"
                  ? "bg-card text-foreground shadow-xs ring-1 ring-border/80"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              {copy.grid}
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("table")}
              aria-pressed={viewMode === "table"}
              onPointerEnter={onTableIntent}
              onFocus={onTableIntent}
              onTouchStart={onTableIntent}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-all",
                viewMode === "table"
                  ? "bg-card text-foreground shadow-xs ring-1 ring-border/80"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <List className="h-3.5 w-3.5" />
              {copy.table}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
});

export type { ViewMode };
