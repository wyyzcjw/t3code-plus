// E9 pure geometry/launcher logic, adapted from t3code-enhancer v0.2.7
// floating-panels/tab-bar runtime: 18px snap threshold, 8px edge margin.

export interface FloatFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export const FLOAT_MIN_WIDTH = 320;
export const FLOAT_MIN_HEIGHT = 240;
export const FLOAT_SNAP_THRESHOLD = 18;
export const FLOAT_EDGE_MARGIN = 8;
/** Below this window width floating panels are disabled (mobile / narrow). */
export const FLOAT_NARROW_BREAKPOINT = 900;
/** Downward pointer travel from the tab strip that turns a drag into float-out. */
export const TAB_DRAG_OUT_DISTANCE = 56;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max));

/** Keeps a frame at least minimum-sized and fully inside the viewport. */
export function clampFloatFrame(frame: FloatFrame, viewport: ViewportSize): FloatFrame {
  const width = clamp(frame.width, FLOAT_MIN_WIDTH, Math.max(FLOAT_MIN_WIDTH, viewport.width));
  const height = clamp(frame.height, FLOAT_MIN_HEIGHT, Math.max(FLOAT_MIN_HEIGHT, viewport.height));
  return {
    width,
    height,
    x: clamp(frame.x, 0, viewport.width - width),
    y: clamp(frame.y, 0, viewport.height - height),
  };
}

/** Snaps near-edge positions to the edge margin, then clamps into view. */
export function snapFloatFrame(frame: FloatFrame, viewport: ViewportSize): FloatFrame {
  let { x, y } = frame;
  if (Math.abs(x - FLOAT_EDGE_MARGIN) <= FLOAT_SNAP_THRESHOLD || x < FLOAT_EDGE_MARGIN) {
    x = FLOAT_EDGE_MARGIN;
  } else if (
    Math.abs(viewport.width - (x + frame.width) - FLOAT_EDGE_MARGIN) <= FLOAT_SNAP_THRESHOLD
  ) {
    x = viewport.width - frame.width - FLOAT_EDGE_MARGIN;
  }
  if (Math.abs(y - FLOAT_EDGE_MARGIN) <= FLOAT_SNAP_THRESHOLD || y < FLOAT_EDGE_MARGIN) {
    y = FLOAT_EDGE_MARGIN;
  } else if (
    Math.abs(viewport.height - (y + frame.height) - FLOAT_EDGE_MARGIN) <= FLOAT_SNAP_THRESHOLD
  ) {
    y = viewport.height - frame.height - FLOAT_EDGE_MARGIN;
  }
  return clampFloatFrame({ ...frame, x, y }, viewport);
}

export function moveFloatFrame(
  frame: FloatFrame,
  dx: number,
  dy: number,
  viewport: ViewportSize,
): FloatFrame {
  return snapFloatFrame({ ...frame, x: frame.x + dx, y: frame.y + dy }, viewport);
}

export type FloatResizeDirection = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Eight-direction resize honoring minimum size and viewport bounds. */
export function resizeFloatFrame(
  frame: FloatFrame,
  direction: FloatResizeDirection,
  dx: number,
  dy: number,
  viewport: ViewportSize,
): FloatFrame {
  let { x, y, width, height } = frame;
  if (direction.includes("e")) width += dx;
  if (direction.includes("s")) height += dy;
  if (direction.includes("w")) {
    const nextWidth = Math.max(FLOAT_MIN_WIDTH, width - dx);
    x += width - nextWidth;
    width = nextWidth;
  }
  if (direction.includes("n")) {
    const nextHeight = Math.max(FLOAT_MIN_HEIGHT, height - dy);
    y += height - nextHeight;
    height = nextHeight;
  }
  return clampFloatFrame({ x, y, width, height }, viewport);
}

/** Cascading default placement so simultaneous floats do not stack exactly. */
export function defaultFloatFrame(index: number, viewport: ViewportSize): FloatFrame {
  const width = Math.min(560, Math.max(FLOAT_MIN_WIDTH, viewport.width - 96));
  const height = Math.min(480, Math.max(FLOAT_MIN_HEIGHT, viewport.height - 120));
  const offset = (index % 6) * 28;
  return clampFloatFrame(
    {
      x: viewport.width - width - 48 - offset,
      y: 72 + offset,
      width,
      height,
    },
    viewport,
  );
}

/**
 * A tab drag becomes a float-out only when it travels clearly downward out
 * of the strip; horizontal travel stays with the upstream reorder drag.
 */
export function tabDraggedOut(start: { x: number; y: number }, current: { x: number; y: number }) {
  const dy = current.y - start.y;
  const dx = Math.abs(current.x - start.x);
  return dy >= TAB_DRAG_OUT_DISTANCE && dy > dx;
}

/** Pointer released over the tab strip docks the float back (drag-back merge). */
export function pointerOverRect(
  point: { x: number; y: number },
  rect: { left: number; top: number; right: number; bottom: number } | null,
): boolean {
  if (rect === null) return false;
  return (
    point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
  );
}

export function floatingPanelsAllowed(viewportWidth: number): boolean {
  return viewportWidth >= FLOAT_NARROW_BREAKPOINT;
}

/**
 * Launcher query handling: a domain or full URL opens directly in the
 * browser surface; anything else is a web search. Returns null for empty.
 */
export function launcherAddress(query: string): string | null {
  const trimmed = query.trim();
  if (trimmed === "") return null;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return trimmed;
  if (/^[^\s.]+\.[a-z]{2,}([/?#]\S*)?$/i.test(trimmed)) return `https://${trimmed}`;
  if (/^localhost(:\d+)?([/?#]\S*)?$/i.test(trimmed)) return `http://${trimmed}`;
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

export interface LauncherActionLike {
  readonly label: string;
  readonly shortcut: string;
  readonly available: boolean;
}

/** Filters launcher tiles by label or shortcut; empty query keeps all. */
export function filterLauncherActions<T extends LauncherActionLike>(
  actions: readonly T[],
  query: string,
): readonly T[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return actions;
  return actions.filter(
    (action) =>
      action.label.toLowerCase().includes(needle) || action.shortcut.toLowerCase() === needle,
  );
}

/**
 * Enter in the launcher search: an exact tile match wins for short queries,
 * otherwise the query is treated as an address/search for the browser.
 */
export function launcherEnterTarget<T extends LauncherActionLike>(
  actions: readonly T[],
  query: string,
):
  | { readonly kind: "action"; readonly action: T }
  | { readonly kind: "address"; readonly url: string }
  | null {
  const trimmed = query.trim();
  if (trimmed === "") return null;
  const exact = actions.find(
    (action) =>
      action.available &&
      (action.label.toLowerCase() === trimmed.toLowerCase() ||
        action.shortcut.toLowerCase() === trimmed.toLowerCase()),
  );
  if (exact) return { kind: "action", action: exact };
  const url = launcherAddress(trimmed);
  return url === null ? null : { kind: "address", url };
}
