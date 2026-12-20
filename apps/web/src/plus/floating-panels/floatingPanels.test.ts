import { describe, expect, it } from "vite-plus/test";

import {
  clampFloatFrame,
  defaultFloatFrame,
  filterLauncherActions,
  FLOAT_MIN_HEIGHT,
  FLOAT_MIN_WIDTH,
  floatingPanelsAllowed,
  launcherAddress,
  launcherEnterTarget,
  moveFloatFrame,
  pointerOverRect,
  resizeFloatFrame,
  snapFloatFrame,
  tabDraggedOut,
} from "./floatingLogic";
import { parsePersistedFloatingState, usePlusFloatingStore } from "./floatingStore";

const viewport = { width: 1600, height: 1000 };

describe("floating frame geometry", () => {
  it("clamps to minimum size and viewport", () => {
    const frame = clampFloatFrame({ x: 5000, y: -50, width: 100, height: 100 }, viewport);
    expect(frame.width).toBe(FLOAT_MIN_WIDTH);
    expect(frame.height).toBe(FLOAT_MIN_HEIGHT);
    expect(frame.x).toBe(viewport.width - FLOAT_MIN_WIDTH);
    expect(frame.y).toBe(0);
  });

  it("snaps near edges to the 8px margin", () => {
    expect(snapFloatFrame({ x: 20, y: 500, width: 400, height: 300 }, viewport).x).toBe(8);
    expect(
      snapFloatFrame({ x: viewport.width - 400 - 24, y: 500, width: 400, height: 300 }, viewport).x,
    ).toBe(viewport.width - 400 - 8);
    expect(snapFloatFrame({ x: 300, y: 500, width: 400, height: 300 }, viewport).x).toBe(300);
  });

  it("resizes from all directions with minimum size", () => {
    const frame = { x: 400, y: 300, width: 500, height: 400 };
    expect(resizeFloatFrame(frame, "se", 100, 50, viewport)).toMatchObject({
      width: 600,
      height: 450,
    });
    const west = resizeFloatFrame(frame, "w", 100, 0, viewport);
    expect(west).toMatchObject({ x: 500, width: 400 });
    const shrunk = resizeFloatFrame(frame, "nw", 1000, 1000, viewport);
    expect(shrunk.width).toBe(FLOAT_MIN_WIDTH);
    expect(shrunk.height).toBe(FLOAT_MIN_HEIGHT);
    expect(shrunk.x + shrunk.width).toBe(900);
    expect(shrunk.y + shrunk.height).toBe(700);
  });

  it("moves and cascades defaults inside the viewport", () => {
    const moved = moveFloatFrame({ x: 100, y: 100, width: 400, height: 300 }, -500, 0, viewport);
    expect(moved.x).toBe(8);
    const first = defaultFloatFrame(0, viewport);
    const second = defaultFloatFrame(1, viewport);
    expect(second.x).not.toBe(first.x);
    expect(first.x + first.width).toBeLessThanOrEqual(viewport.width);
  });

  it("detects drag-out and drag-back", () => {
    expect(tabDraggedOut({ x: 100, y: 20 }, { x: 110, y: 90 })).toBe(true);
    expect(tabDraggedOut({ x: 100, y: 20 }, { x: 300, y: 60 })).toBe(false);
    expect(tabDraggedOut({ x: 100, y: 20 }, { x: 105, y: 40 })).toBe(false);
    const rect = { left: 0, top: 0, right: 800, bottom: 40 };
    expect(pointerOverRect({ x: 400, y: 20 }, rect)).toBe(true);
    expect(pointerOverRect({ x: 400, y: 200 }, rect)).toBe(false);
    expect(pointerOverRect({ x: 400, y: 20 }, null)).toBe(false);
  });

  it("disables floating on narrow windows", () => {
    expect(floatingPanelsAllowed(899)).toBe(false);
    expect(floatingPanelsAllowed(900)).toBe(true);
  });
});

describe("launcher logic", () => {
  const actions = [
    { label: "Browser", shortcut: "B", available: true },
    { label: "Terminal", shortcut: "T", available: true },
    { label: "Files", shortcut: "F", available: false },
  ];

  it("classifies addresses and searches", () => {
    expect(launcherAddress("")).toBeNull();
    expect(launcherAddress("https://example.com/a")).toBe("https://example.com/a");
    expect(launcherAddress("example.com/docs")).toBe("https://example.com/docs");
    expect(launcherAddress("localhost:5173")).toBe("http://localhost:5173");
    expect(launcherAddress("hello world")).toBe("https://www.google.com/search?q=hello%20world");
  });

  it("filters tiles and resolves Enter", () => {
    expect(filterLauncherActions(actions, "term")).toHaveLength(1);
    expect(filterLauncherActions(actions, "")).toHaveLength(3);
    expect(launcherEnterTarget(actions, "t")).toEqual({ kind: "action", action: actions[1] });
    expect(launcherEnterTarget(actions, "f")).toEqual({
      kind: "address",
      url: "https://www.google.com/search?q=f",
    });
    expect(launcherEnterTarget(actions, "example.com")).toEqual({
      kind: "address",
      url: "https://example.com",
    });
    expect(launcherEnterTarget(actions, " ")).toBeNull();
  });
});

describe("floating store recycle and persistence", () => {
  it("floats, docks, recycles all, and keeps frames", () => {
    const store = usePlusFloatingStore.getState();
    store.floatSurface("scope-a", "s1", viewport);
    store.floatSurface("scope-a", "s2", viewport);
    store.floatSurface("scope-a", "s1", viewport);
    let scope = usePlusFloatingStore.getState().scopes["scope-a"];
    expect(scope?.floated).toEqual(["s1", "s2"]);
    const frame = scope?.frames["s1"];
    expect(frame).toBeDefined();

    store.dockSurface("scope-a", "s1");
    scope = usePlusFloatingStore.getState().scopes["scope-a"];
    expect(scope?.floated).toEqual(["s2"]);
    expect(scope?.frames["s1"]).toEqual(frame);

    store.dockAll("scope-a");
    scope = usePlusFloatingStore.getState().scopes["scope-a"];
    expect(scope?.floated).toEqual([]);
    expect(scope?.frames["s2"]).toBeDefined();
  });

  it("prunes dead surfaces and raises focus order", () => {
    const store = usePlusFloatingStore.getState();
    store.floatSurface("scope-b", "s1", viewport);
    store.floatSurface("scope-b", "s2", viewport);
    store.raiseSurface("scope-b", "s1");
    expect(usePlusFloatingStore.getState().scopes["scope-b"]?.zOrder).toEqual(["s2", "s1"]);
    store.pruneScope("scope-b", ["s2"]);
    const scope = usePlusFloatingStore.getState().scopes["scope-b"];
    expect(scope?.floated).toEqual(["s2"]);
    expect(scope?.zOrder).toEqual(["s2"]);
  });

  it("parses persisted state defensively", () => {
    expect(parsePersistedFloatingState(null).scopes).toEqual({});
    expect(parsePersistedFloatingState("{broken").scopes).toEqual({});
    expect(parsePersistedFloatingState('{"version":2,"scopes":{}}').scopes).toEqual({});
    const parsed = parsePersistedFloatingState(
      JSON.stringify({
        version: 1,
        swapped: true,
        scopes: {
          a: {
            floated: ["s1", 42],
            frames: { s1: { x: 1, y: 2, width: 400, height: 300 }, bad: { x: "no" } },
          },
        },
      }),
    );
    expect(parsed.swapped).toBe(true);
    expect(parsed.scopes["a"]?.floated).toEqual(["s1"]);
    expect(parsed.scopes["a"]?.frames["bad"]).toBeUndefined();
  });
});
