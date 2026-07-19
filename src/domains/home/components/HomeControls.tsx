import { memo } from "react";
import { Grid3X3, List, Search } from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { Badge } from "@/shared/ui/Badge";
import { useLang } from "@/shared/i18n/LangProvider";
import { useIsMobile } from "@/shared/utils/useMediaQuery";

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
}: HomeControlsProps) {
  const { t } = useLang();
  const isMobile = useIsMobile();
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
    <section className="grid gap-4 rounded-2xl border border-border/60 bg-card/70 p-5 shadow-sm backdrop-blur">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            className="h-10 w-full rounded-xl border border-input bg-background pl-10 pr-4 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/20"
            placeholder={copy.searchPlaceholder}
            value={searchTerm}
            onChange={(event) => onSearchTermChange(event.target.value)}
          />
        </div>

        <div className="flex w-full items-center gap-2 rounded-xl border border-border/60 bg-background/80 p-1 sm:w-auto lg:self-end">
          <Button variant={viewMode === "grid" ? "secondary" : "ghost"} size="sm" onClick={() => onViewModeChange("grid")}>
            <Grid3X3 className="h-4 w-4" />
            {copy.grid}
          </Button>
          {tableSupported ? (
            <Button variant={viewMode === "table" ? "secondary" : "ghost"} size="sm" onClick={() => onViewModeChange("table")}>
              <List className="h-4 w-4" />
              {copy.table}
            </Button>
          ) : (
            <div className="px-3 text-xs text-muted-foreground">{isMobile ? copy.grid : copy.table}</div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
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

      <div className="text-sm text-muted-foreground">
        {searchTerm.trim() ? copy.found : copy.total}
      </div>
    </section>
  );
});

export type { ViewMode };
