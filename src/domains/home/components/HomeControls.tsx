import { memo } from "react";
import { Grid3X3, List, Search } from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { Badge } from "@/shared/ui/Badge";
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
    found: searchTerm.trim()
      ? `${filteredCount} / ${totalCount}`
      : `${filteredCount} / ${totalCount}`,
    total: `${filteredCount} / ${totalCount} · ${onlineCount}`,
    grid: t("home.controls.grid"),
    table: t("home.controls.table"),
  };

  return (
    <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/60 bg-card/70 px-4 py-3 shadow-sm backdrop-blur">
      <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          className="h-9 w-full rounded-xl border border-input bg-background pl-10 pr-4 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/20"
          placeholder={copy.searchPlaceholder}
          value={searchTerm}
          onChange={(event) => onSearchTermChange(event.target.value)}
        />
      </div>

      {groups.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant={selectedGroup === "all" ? "default" : "outline"}
            className="cursor-pointer"
            role="button"
            tabIndex={0}
            aria-pressed={selectedGroup === "all"}
            onClick={() => onSelectedGroupChange("all")}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelectedGroupChange("all");
              }
            }}
          >
            {copy.all}
          </Badge>
          {groups.map((group) => (
            <Badge
              key={group}
              variant={selectedGroup === group ? "default" : "outline"}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-pressed={selectedGroup === group}
              onClick={() => onSelectedGroupChange(group)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectedGroupChange(group);
                }
              }}
            >
              {group}
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="flex w-full items-center justify-between gap-3 sm:ml-auto sm:w-auto">
        <span className="text-xs tabular-nums text-muted-foreground">
          {searchTerm.trim() ? copy.found : copy.total}
        </span>
        {tableSupported ? (
          <div className="flex items-center gap-1 rounded-lg border border-border/60 bg-background/80 p-0.5">
            <Button variant={viewMode === "grid" ? "secondary" : "ghost"} size="sm" onClick={() => onViewModeChange("grid")}>
              <Grid3X3 className="h-4 w-4" />
              {copy.grid}
            </Button>
            <Button
              variant={viewMode === "table" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => onViewModeChange("table")}
              onPointerEnter={onTableIntent}
              onFocus={onTableIntent}
              onTouchStart={onTableIntent}
            >
              <List className="h-4 w-4" />
              {copy.table}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
});

export type { ViewMode };
