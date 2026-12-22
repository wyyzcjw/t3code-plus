import { describe, expect, it } from "vite-plus/test";
import {
  resolveSidebarDropTarget,
  sidebarMarkerId,
  type SidebarListItem,
} from "../../components/Sidebar.logic";
import { createSidebarSortingStrategy } from "../../components/Sidebar.drag";
import {
  adjustInsertionSlotForTopWorkingShelf,
  hasTopWorkingShelf,
  isBottomShelfHeader,
  resolveFirstBottomShelfSelector,
  resolveWorkingShelfPlacement,
} from "./workingShelfTop";

const marker = (name: Extract<SidebarListItem, { kind: "marker" }>["marker"]): SidebarListItem => ({
  kind: "marker",
  marker: name,
});

const thread = (
  key: string,
  section: Extract<SidebarListItem, { kind: "thread" }>["section"],
  group?: string,
): SidebarListItem => ({
  kind: "thread",
  key,
  section,
  ...(group === undefined ? {} : { group }),
});

describe("workingShelfTop", () => {
  it("extracts Working shelf to top in both flat and folder modes when T29 is enabled", () => {
    expect(
      resolveWorkingShelfPlacement({
        plusWorkingTopEnabled: true,
        upstreamWorkingShelfEnabled: true,
        hasFolderGroups: false,
      }),
    ).toEqual({ enabled: true, position: "top" });

    expect(
      resolveWorkingShelfPlacement({
        plusWorkingTopEnabled: true,
        upstreamWorkingShelfEnabled: true,
        hasFolderGroups: true,
      }),
    ).toEqual({ enabled: true, position: "top" });

    expect(
      resolveWorkingShelfPlacement({
        plusWorkingTopEnabled: true,
        upstreamWorkingShelfEnabled: false,
        hasFolderGroups: false,
      }),
    ).toEqual({ enabled: false, position: "top" });
  });

  it("falls back to upstream bottom shelf placement when T29 is disabled (Vanilla)", () => {
    expect(
      resolveWorkingShelfPlacement({
        plusWorkingTopEnabled: false,
        upstreamWorkingShelfEnabled: true,
        hasFolderGroups: false,
      }),
    ).toEqual({ enabled: true, position: "bottom" });

    expect(
      resolveWorkingShelfPlacement({
        plusWorkingTopEnabled: false,
        upstreamWorkingShelfEnabled: true,
        hasFolderGroups: true,
      }),
    ).toEqual({ enabled: false, position: "bottom" });
  });

  it("identifies top Working shelf vs bottom shelf headers", () => {
    const topItems: SidebarListItem[] = [
      marker("pinned-header"),
      marker("pinned-divider"),
      marker("working-header"),
      thread("w1", "working"),
      marker("active-placeholder"),
      thread("a1", "active"),
      marker("settled-header"),
    ];
    const bottomItems: SidebarListItem[] = [
      marker("pinned-header"),
      marker("pinned-divider"),
      marker("active-placeholder"),
      thread("a1", "active"),
      marker("working-header"),
      thread("w1", "working"),
      marker("settled-header"),
    ];

    expect(hasTopWorkingShelf(topItems)).toBe(true);
    expect(hasTopWorkingShelf(bottomItems)).toBe(false);
    expect(isBottomShelfHeader(marker("working-header"), true)).toBe(false);
    expect(isBottomShelfHeader(marker("working-header"), false)).toBe(true);
    expect(isBottomShelfHeader(marker("snoozed-header"), true)).toBe(true);
    expect(isBottomShelfHeader(marker("settled-header"), true)).toBe(true);
    expect(resolveFirstBottomShelfSelector("top")).not.toContain("sidebar-working-header");
    expect(resolveFirstBottomShelfSelector("bottom")).toContain("sidebar-working-header");
  });

  it("keeps drag drops inside Active when a top Working shelf sits above Active", () => {
    const items: SidebarListItem[] = [
      marker("pinned-header"),
      thread("p1", "pinned"),
      marker("pinned-divider"),
      marker("working-header"),
      thread("w1", "working"),
      marker("active-placeholder"),
      { kind: "group", key: "heading", section: "active", group: "G" },
      thread("g1", "active", "G"),
      thread("g2", "active", "G"),
      thread("a1", "active"),
      marker("settled-header"),
      marker("settled-placeholder"),
    ];

    expect(resolveSidebarDropTarget(items, "a1", sidebarMarkerId("working-header"))).toBeNull();

    const intoGroup = resolveSidebarDropTarget(items, "a1", "g1");
    expect(intoGroup).not.toBeNull();
    expect(intoGroup?.section).toBe("active");
    expect(intoGroup?.group).toBe("G");
    expect(intoGroup?.activeOrder).toContain("a1");
    expect(intoGroup?.activeOrder).not.toContain("w1");

    const ungroupedItems: SidebarListItem[] = [
      marker("pinned-header"),
      thread("p1", "pinned"),
      marker("pinned-divider"),
      marker("working-header"),
      thread("w1", "working"),
      marker("active-placeholder"),
      thread("a1", "active"),
      marker("settled-header"),
      marker("settled-placeholder"),
    ];
    const fromPinnedToActive = resolveSidebarDropTarget(
      ungroupedItems,
      "p1",
      sidebarMarkerId("pinned-divider"),
    );
    expect(fromPinnedToActive).not.toBeNull();
    expect(fromPinnedToActive?.section).toBe("active");
    expect(fromPinnedToActive?.activeOrder).toEqual(["p1", "a1"]);

    const adjusted = adjustInsertionSlotForTopWorkingShelf(
      ungroupedItems.filter((item) => !(item.kind === "thread" && item.key === "p1")),
      marker("pinned-divider"),
      2,
      true,
    );
    expect(adjusted).toBe(5);
  });

  it("keeps a top Working shelf stationary during Active sorting strategy projection", () => {
    const items: SidebarListItem[] = [
      marker("pinned-header"),
      marker("pinned-divider"),
      marker("working-header"),
      thread("w1", "working"),
      marker("active-placeholder"),
      thread("a1", "active"),
      thread("a2", "active"),
      marker("settled-header"),
      marker("settled-placeholder"),
    ];
    const strategy = createSidebarSortingStrategy({
      items,
      settledOrder: [],
      settledExpanded: false,
      cardHeight: 82,
      slimHeight: 36,
    });
    const heights = [24, 24, 32, 82, 0, 82, 82, 32, 0];
    let top = 0;
    const rects = items.map((item, idx) => {
      const height = heights[idx]!;
      const rect = { top, bottom: top + height, left: 0, right: 240, width: 240, height };
      const isBoundary =
        item.kind === "marker" &&
        (item.marker === "pinned-header" ||
          item.marker === "pinned-divider" ||
          item.marker === "active-placeholder");
      top += height + (isBoundary ? 0 : 1);
      return rect;
    });
    const activeIndex = items.findIndex((item) => item.kind === "thread" && item.key === "a2");
    const overIndex = items.findIndex((item) => item.kind === "thread" && item.key === "a1");
    const activeNodeRect = rects[activeIndex] ?? null;
    const workingHeaderIndex = items.findIndex(
      (item) => item.kind === "marker" && item.marker === "working-header",
    );
    const workingRowIndex = items.findIndex((item) => item.kind === "thread" && item.key === "w1");
    const a1Index = overIndex;

    expect(
      strategy({ rects, activeNodeRect, activeIndex, overIndex, index: workingHeaderIndex }),
    ).toEqual({
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
    });
    expect(
      strategy({ rects, activeNodeRect, activeIndex, overIndex, index: workingRowIndex }),
    ).toEqual({
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
    });
    expect(strategy({ rects, activeNodeRect, activeIndex, overIndex, index: a1Index })?.y).toBe(83);
  });
});
