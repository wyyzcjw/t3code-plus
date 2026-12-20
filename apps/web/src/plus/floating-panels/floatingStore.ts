import { create } from "zustand";

import {
  clampFloatFrame,
  defaultFloatFrame,
  type FloatFrame,
  type ViewportSize,
} from "./floatingLogic";

// E9 float state in localStorage only; upstream schemas are never modified,
// so docking or switching off returns the surface with its session intact.

export interface FloatingScopeState {
  readonly floated: ReadonlyArray<string>;
  readonly frames: Readonly<Record<string, FloatFrame>>;
  readonly zOrder: ReadonlyArray<string>;
}

interface PersistedState {
  readonly version: 1;
  readonly swapped: boolean;
  readonly scopes: Readonly<Record<string, FloatingScopeState>>;
}

const STORAGE_KEY = "t3code-plus:floating-panels:v1";
const EMPTY_SCOPE: FloatingScopeState = { floated: [], frames: {}, zOrder: [] };

function isFrame(value: unknown): value is FloatFrame {
  if (typeof value !== "object" || value === null) return false;
  const frame = value as Record<string, unknown>;
  return ["x", "y", "width", "height"].every(
    (key) => typeof frame[key] === "number" && Number.isFinite(frame[key]),
  );
}

export function parsePersistedFloatingState(raw: string | null): PersistedState {
  const fallback: PersistedState = { version: 1, swapped: false, scopes: {} };
  if (raw === null) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (parsed.version !== 1 || typeof parsed.scopes !== "object" || parsed.scopes === null) {
      return fallback;
    }
    const scopes: Record<string, FloatingScopeState> = {};
    for (const [scope, value] of Object.entries(parsed.scopes)) {
      if (typeof value !== "object" || value === null) continue;
      const entry = value as Partial<FloatingScopeState>;
      const floated = Array.isArray(entry.floated)
        ? entry.floated.filter((id): id is string => typeof id === "string")
        : [];
      const frames: Record<string, FloatFrame> = {};
      if (typeof entry.frames === "object" && entry.frames !== null) {
        for (const [id, frame] of Object.entries(entry.frames)) {
          if (isFrame(frame)) frames[id] = frame;
        }
      }
      scopes[scope] = {
        floated,
        frames,
        zOrder: floated.filter((id) => frames[id] !== undefined),
      };
    }
    return { version: 1, swapped: parsed.swapped === true, scopes };
  } catch {
    return fallback;
  }
}

function loadPersisted(): PersistedState {
  try {
    return parsePersistedFloatingState(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return { version: 1, swapped: false, scopes: {} };
  }
}

function persist(state: PersistedState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: floats keep working for this session.
  }
}

interface FloatingPanelsState {
  readonly swapped: boolean;
  readonly scopes: Readonly<Record<string, FloatingScopeState>>;
  // E3 tray hook: setPlusFloatingHostHidden mirrors tray hide/show.
  readonly hostHidden: boolean;
  readonly floatSurface: (scope: string, surfaceId: string, viewport: ViewportSize) => void;
  readonly dockSurface: (scope: string, surfaceId: string) => void;
  /** Recycles every float in a scope back to the docked panel (switch off / narrow). */
  readonly dockAll: (scope: string) => void;
  readonly setFrame: (scope: string, surfaceId: string, frame: FloatFrame) => void;
  readonly raiseSurface: (scope: string, surfaceId: string) => void;
  /** Drops floats whose surface no longer exists; frames are kept for re-float. */
  readonly pruneScope: (scope: string, liveSurfaceIds: ReadonlyArray<string>) => void;
  readonly toggleSwapped: () => void;
  readonly setHostHidden: (hidden: boolean) => void;
}

const initial =
  typeof window === "undefined"
    ? { version: 1 as const, swapped: false, scopes: {} }
    : loadPersisted();

export const usePlusFloatingStore = create<FloatingPanelsState>()((set, get) => {
  const update = (next: Partial<PersistedState>) => {
    const merged: PersistedState = {
      version: 1,
      swapped: next.swapped ?? get().swapped,
      scopes: next.scopes ?? get().scopes,
    };
    set(merged);
    persist(merged);
  };
  const updateScope = (scope: string, next: FloatingScopeState) => {
    update({ scopes: { ...get().scopes, [scope]: next } });
  };
  return {
    swapped: initial.swapped,
    scopes: initial.scopes,
    hostHidden: false,
    floatSurface: (scope, surfaceId, viewport) => {
      const current = get().scopes[scope] ?? EMPTY_SCOPE;
      if (current.floated.includes(surfaceId)) return;
      const remembered = current.frames[surfaceId];
      const frame = clampFloatFrame(
        remembered ?? defaultFloatFrame(current.floated.length, viewport),
        viewport,
      );
      updateScope(scope, {
        floated: [...current.floated, surfaceId],
        frames: { ...current.frames, [surfaceId]: frame },
        zOrder: [...current.zOrder.filter((id) => id !== surfaceId), surfaceId],
      });
    },
    dockSurface: (scope, surfaceId) => {
      const current = get().scopes[scope] ?? EMPTY_SCOPE;
      if (!current.floated.includes(surfaceId)) return;
      updateScope(scope, {
        ...current,
        floated: current.floated.filter((id) => id !== surfaceId),
        zOrder: current.zOrder.filter((id) => id !== surfaceId),
      });
    },
    dockAll: (scope) => {
      const current = get().scopes[scope] ?? EMPTY_SCOPE;
      if (current.floated.length === 0) return;
      updateScope(scope, { ...current, floated: [], zOrder: [] });
    },
    setFrame: (scope, surfaceId, frame) => {
      const current = get().scopes[scope] ?? EMPTY_SCOPE;
      updateScope(scope, { ...current, frames: { ...current.frames, [surfaceId]: frame } });
    },
    raiseSurface: (scope, surfaceId) => {
      const current = get().scopes[scope] ?? EMPTY_SCOPE;
      if (current.zOrder[current.zOrder.length - 1] === surfaceId) return;
      updateScope(scope, {
        ...current,
        zOrder: [...current.zOrder.filter((id) => id !== surfaceId), surfaceId],
      });
    },
    pruneScope: (scope, liveSurfaceIds) => {
      const current = get().scopes[scope] ?? EMPTY_SCOPE;
      const live = new Set(liveSurfaceIds);
      const floated = current.floated.filter((id) => live.has(id));
      if (floated.length === current.floated.length) return;
      updateScope(scope, {
        ...current,
        floated,
        zOrder: current.zOrder.filter((id) => live.has(id)),
      });
    },
    toggleSwapped: () => update({ swapped: !get().swapped }),
    setHostHidden: (hidden) => set({ hostHidden: hidden }),
  };
});

/** E3 tray branch entry point; see `hostHidden` above. */
export function setPlusFloatingHostHidden(hidden: boolean): void {
  usePlusFloatingStore.getState().setHostHidden(hidden);
}

export function floatingScopeState(
  scopes: Readonly<Record<string, FloatingScopeState>>,
  scope: string,
): FloatingScopeState {
  return scopes[scope] ?? EMPTY_SCOPE;
}
