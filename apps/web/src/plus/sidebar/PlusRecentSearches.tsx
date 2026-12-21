// E10 recent-search panel, presentation only: persistence stays in the
// upstream localStorage store, keyboard selection stays in Sidebar. Same
// listbox ids/roles as upstream, plus heading, per-item removal, empty state.
import { useGT } from "gt-react";
import { ArrowUpLeftIcon, HistoryIcon, Trash2Icon, XIcon } from "lucide-react";

import { Button } from "../../components/ui/button";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { SidebarMenuButton } from "../../components/ui/sidebar";
import { cn } from "../../lib/utils";
import { textDirection } from "../../textDirection";
import { visibleRecentSearches } from "./sidebarSearch.logic";

export interface PlusRecentSearchesProps {
  readonly queries: ReadonlyArray<string>;
  readonly activeIndex: number;
  readonly isKeyboardHighlight: boolean;
  readonly onHighlight: (index: number) => void;
  readonly onSelect: (query: string) => void;
  readonly onRemove: (query: string) => void;
  readonly onClearAll: () => void;
  readonly resultId: (index: number) => string;
  readonly scrollIntoView: (node: HTMLElement | null) => void;
}

export function PlusRecentSearches({
  queries,
  activeIndex,
  isKeyboardHighlight,
  onHighlight,
  onSelect,
  onRemove,
  onClearAll,
  resultId,
  scrollIntoView,
}: PlusRecentSearchesProps) {
  const gt = useGT();
  const visible = visibleRecentSearches(queries);
  return (
    <div data-plus-recent-searches="" className="flex min-w-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-1.5">
        <span className="truncate text-xs font-medium text-(--plus-color-text-muted)">
          {gt`Recent searches`}
        </span>
        {visible.length > 0 ? (
          <SharedTooltipTrigger
            label={gt`Clear search history`}
            render={
              <Button
                type="button"
                size="icon-micro"
                variant="ghost-muted"
                className="shrink-0"
                aria-label={gt`Clear search history`}
                onPointerDown={(event) => event.preventDefault()}
                onClick={onClearAll}
              />
            }
          >
            <Trash2Icon aria-hidden className="size-3.5" />
          </SharedTooltipTrigger>
        ) : null}
      </div>
      {visible.length === 0 ? (
        <p role="status" className="px-2 py-6 text-center text-xs text-(--plus-color-text-muted)">
          {gt`No recent searches yet`}
        </p>
      ) : (
        <ul
          id="sidebar-thread-search-results"
          role="listbox"
          aria-label={gt`Recent searches`}
          className="flex flex-col gap-px"
        >
          {visible.map((query, index) => (
            <li
              key={query}
              role="presentation"
              className="group/recent-search flex min-w-0 items-center"
              ref={index === 0 ? scrollIntoView : undefined}
            >
              <SidebarMenuButton
                type="button"
                role="option"
                tabIndex={-1}
                id={resultId(index)}
                aria-selected={activeIndex === index}
                isActive={activeIndex === index}
                ref={activeIndex === index && isKeyboardHighlight ? scrollIntoView : undefined}
                className="min-w-0 flex-1"
                onMouseMove={() => {
                  if (activeIndex !== index) onHighlight(index);
                }}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => onSelect(query)}
              >
                <HistoryIcon aria-hidden className="size-3.5 shrink-0 opacity-60" />
                <span className="min-w-0 flex-1 truncate" dir={textDirection(query) ?? "auto"}>
                  {query}
                </span>
                <ArrowUpLeftIcon
                  aria-hidden
                  className={cn(
                    "size-3.5 rtl:-scale-x-100",
                    activeIndex !== index && "opacity-60 group-hover/recent-search:opacity-100",
                  )}
                />
              </SidebarMenuButton>
              <span className="shrink-0 opacity-0 group-hover/recent-search:opacity-100 focus-within:opacity-100">
                <Button
                  type="button"
                  size="icon-micro"
                  variant="ghost-muted"
                  aria-label={gt`Remove from recent searches: ${{ query }}`}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => onRemove(query)}
                >
                  <XIcon aria-hidden className="size-3" />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
