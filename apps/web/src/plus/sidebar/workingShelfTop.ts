import type { SidebarListItem } from "../../components/Sidebar.logic";

export type WorkingShelfPosition = "top" | "bottom";

/**
 * Isolated storage key for the top-extracted Working shelf expansion state so
 * disabling T29 (or switching to Vanilla) leaves upstream's bottom shelf state untouched.
 */
export const WORKING_SHELF_TOP_EXPANDED_KEY = "tplus:sidebar:working-top-expanded";

export function resolveWorkingShelfPlacement(input: {
  readonly plusWorkingTopEnabled: boolean;
  readonly upstreamWorkingShelfEnabled: boolean;
  readonly hasFolderGroups: boolean;
}): {
  readonly enabled: boolean;
  readonly position: WorkingShelfPosition;
} {
  const position: WorkingShelfPosition = input.plusWorkingTopEnabled ? "top" : "bottom";
  const enabled =
    input.upstreamWorkingShelfEnabled && (!input.hasFolderGroups || position === "top");
  return { enabled, position };
}

export function resolveFirstBottomShelfSelector(position: WorkingShelfPosition): string {
  return position === "top"
    ? '[data-testid="sidebar-snoozed-header"], [data-testid="sidebar-settled-header"]'
    : '[data-testid="sidebar-working-header"], [data-testid="sidebar-snoozed-header"], [data-testid="sidebar-settled-header"]';
}

export function hasTopWorkingShelf(items: readonly SidebarListItem[] | undefined): boolean {
  if (!items) return false;
  const workingIndex = items.findIndex(
    (item) => item.kind === "marker" && item.marker === "working-header",
  );
  const activeIndex = items.findIndex(
    (item) => item.kind === "marker" && item.marker === "active-placeholder",
  );
  return workingIndex >= 0 && activeIndex >= 0 && workingIndex < activeIndex;
}

export function isBottomShelfHeader(
  item: SidebarListItem | undefined,
  topWorkingShelf: boolean,
): boolean {
  return (
    item?.kind === "marker" &&
    (item.marker === "snoozed-header" ||
      item.marker === "settled-header" ||
      (!topWorkingShelf && item.marker === "working-header"))
  );
}

/**
 * Adjusts an insertion slot so top-of-Active drops stay inside Active when the Working shelf
 * sits between `pinned-divider` and `active-placeholder`.
 */
export function adjustInsertionSlotForTopWorkingShelf(
  rest: readonly SidebarListItem[],
  over: SidebarListItem,
  at: number,
  down: boolean,
): number | null {
  const activePlaceholderIndex = rest.findIndex(
    (item) => item.kind === "marker" && item.marker === "active-placeholder",
  );
  const workingHeaderIndex = rest.findIndex(
    (item) => item.kind === "marker" && item.marker === "working-header",
  );
  const topWorkingShelf =
    workingHeaderIndex >= 0 &&
    activePlaceholderIndex >= 0 &&
    workingHeaderIndex < activePlaceholderIndex;
  if (over.kind === "marker" && over.marker === "working-header" && topWorkingShelf) {
    return null;
  }
  if (over.kind === "marker" && over.marker === "active-placeholder" && !down) {
    return rest[at] === over ? at + 1 : at;
  }
  if (
    over.kind === "marker" &&
    over.marker === "pinned-divider" &&
    down &&
    topWorkingShelf &&
    at <= workingHeaderIndex
  ) {
    return activePlaceholderIndex + 1;
  }
  return at;
}
