import { useGT } from "gt-react";
import { ArrowLeftRight, Pin, Search, X } from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { cn } from "~/lib/utils";

import {
  clampFloatFrame,
  defaultFloatFrame,
  floatingPanelsAllowed,
  moveFloatFrame,
  pointerOverRect,
  resizeFloatFrame,
  type FloatFrame,
  type FloatResizeDirection,
} from "./floatingLogic";
import { floatingScopeState, usePlusFloatingStore } from "./floatingStore";

/**
 * Shared Plus search-input styling: E9 launcher and E10 sidebar search use
 * the same class; only the placeholder distinguishes launch/jump scope from
 * conversation search.
 */
export const PLUS_SEARCH_INPUT_CLASS =
  "h-9 w-full rounded-(--plus-radius-control) border border-border bg-card ps-9 pe-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

export function PlusLauncherSearch(props: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
}) {
  const gt = useGT();
  return (
    <div className="relative mb-3">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground"
        strokeWidth={1.5}
      />
      <input
        type="search"
        value={props.value}
        onChange={(event) => props.onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            props.onSubmit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            props.onChange("");
            event.currentTarget.blur();
          }
          event.stopPropagation();
        }}
        placeholder={gt`Launch or jump to: surface, URL, or search`}
        aria-label={gt`Launch or jump to: surface, URL, or search`}
        className={PLUS_SEARCH_INPUT_CLASS}
      />
    </div>
  );
}

const RESIZE_HANDLES: ReadonlyArray<{
  readonly direction: FloatResizeDirection;
  readonly className: string;
}> = [
  { direction: "n", className: "top-0 right-3 left-3 h-1.5 cursor-ns-resize" },
  { direction: "s", className: "right-3 bottom-0 left-3 h-1.5 cursor-ns-resize" },
  { direction: "w", className: "top-3 bottom-3 left-0 w-1.5 cursor-ew-resize" },
  { direction: "e", className: "top-3 right-0 bottom-3 w-1.5 cursor-ew-resize" },
  { direction: "nw", className: "top-0 left-0 size-3 cursor-nwse-resize" },
  { direction: "ne", className: "top-0 right-0 size-3 cursor-nesw-resize" },
  { direction: "sw", className: "bottom-0 left-0 size-3 cursor-nesw-resize" },
  { direction: "se", className: "right-0 bottom-0 size-3 cursor-nwse-resize" },
];

function viewport() {
  return { width: window.innerWidth, height: window.innerHeight };
}

function FloatingPanel(props: {
  readonly scope: string;
  readonly surfaceId: string;
  readonly title: string;
  readonly frame: FloatFrame;
  readonly zIndex: number;
  readonly focused: boolean;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const setFrame = usePlusFloatingStore((state) => state.setFrame);
  const dockSurface = usePlusFloatingStore((state) => state.dockSurface);
  const raiseSurface = usePlusFloatingStore((state) => state.raiseSurface);
  const [dragFrame, setDragFrame] = useState<FloatFrame | null>(null);
  const frame = dragFrame ?? props.frame;

  const startPointer = (event: ReactPointerEvent, mode: "move" | FloatResizeDirection) => {
    if (event.button !== 0) return;
    event.preventDefault();
    raiseSurface(props.scope, props.surfaceId);
    const start = { x: event.clientX, y: event.clientY };
    const origin = props.frame;
    let latest = origin;
    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - start.x;
      const dy = moveEvent.clientY - start.y;
      latest =
        mode === "move"
          ? moveFloatFrame(origin, dx, dy, viewport())
          : resizeFloatFrame(origin, mode, dx, dy, viewport());
      setDragFrame(latest);
    };
    const onUp = (upEvent: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setDragFrame(null);
      setFrame(props.scope, props.surfaceId, latest);
      if (mode === "move") {
        const tabBar = document.querySelector("[data-right-panel-tabbar]");
        if (
          pointerOverRect(
            { x: upEvent.clientX, y: upEvent.clientY },
            tabBar?.getBoundingClientRect() ?? null,
          )
        ) {
          dockSurface(props.scope, props.surfaceId);
        }
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const onTitleKeyDown = (event: ReactKeyboardEvent) => {
    const step = event.shiftKey ? 40 : 10;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (event.key === "Escape") {
      event.preventDefault();
      dockSurface(props.scope, props.surfaceId);
      return;
    }
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setFrame(
      props.scope,
      props.surfaceId,
      moveFloatFrame(props.frame, move[0], move[1], viewport()),
    );
  };

  return (
    <section
      role="dialog"
      aria-label={gt`Floating panel: ${{ title: props.title }}`}
      data-plus-floating-panel={props.surfaceId}
      onPointerDownCapture={() => raiseSurface(props.scope, props.surfaceId)}
      className={cn(
        "fixed flex flex-col overflow-hidden rounded-(--plus-radius-panel) border bg-background shadow-lg",
        props.focused ? "border-primary" : "border-border opacity-95",
      )}
      style={{
        left: frame.x,
        top: frame.y,
        width: frame.width,
        height: frame.height,
        zIndex: props.zIndex,
      }}
    >
      <div
        tabIndex={0}
        role="button"
        aria-label={gt`Move floating panel: ${{ title: props.title }}`}
        onKeyDown={onTitleKeyDown}
        onPointerDown={(event) => startPointer(event, "move")}
        className="flex h-9 shrink-0 cursor-grab items-center gap-2 border-b border-border bg-card px-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:cursor-grabbing"
      >
        <span className="min-w-0 flex-1 truncate text-sm text-foreground">{props.title}</span>
        <button
          type="button"
          aria-label={gt`Return to main panel`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => dockSurface(props.scope, props.surfaceId)}
          className="flex size-6 items-center justify-center rounded-(--plus-radius-control) text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <Pin className="size-3.5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          aria-label={gt`Close floating panel and return to main panel`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => dockSurface(props.scope, props.surfaceId)}
          className="flex size-6 items-center justify-center rounded-(--plus-radius-control) text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <X className="size-3.5" strokeWidth={1.5} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{props.children}</div>
      {RESIZE_HANDLES.map((handle) => (
        <div
          key={handle.direction}
          aria-hidden
          onPointerDown={(event) => startPointer(event, handle.direction)}
          className={cn("absolute z-10 touch-none", handle.className)}
        />
      ))}
    </section>
  );
}

export interface FloatingDeckSurface {
  readonly id: string;
  readonly title: string;
}

/**
 * Renders every floated surface of one scope as an in-page floating window.
 * Closing or docking returns the surface to the docked panel; the surface
 * itself (and its session) is never destroyed by floating.
 */
export function PlusFloatingDeck(props: {
  readonly scope: string;
  readonly enabled: boolean;
  readonly surfaces: ReadonlyArray<FloatingDeckSurface>;
  readonly renderSurface: (surfaceId: string) => ReactNode;
}) {
  const scopeState = usePlusFloatingStore((state) => floatingScopeState(state.scopes, props.scope));
  const hostHidden = usePlusFloatingStore((state) => state.hostHidden);
  const dockAll = usePlusFloatingStore((state) => state.dockAll);
  const pruneScope = usePlusFloatingStore((state) => state.pruneScope);
  const toggleSwapped = usePlusFloatingStore((state) => state.toggleSwapped);
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && !floatingPanelsAllowed(window.innerWidth),
  );
  const liveIds = props.surfaces.map((surface) => surface.id).join("\n");
  const enabled = props.enabled && !narrow;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- recycles floats when the switch turns off or the window narrows, and prunes dead surfaces
  useEffect(() => {
    if (!enabled) dockAll(props.scope);
  }, [enabled, dockAll, props.scope]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- prunes floats whose surface was closed upstream
  useEffect(() => {
    pruneScope(props.scope, liveIds === "" ? [] : liveIds.split("\n"));
  }, [liveIds, pruneScope, props.scope]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tracks the narrow-window breakpoint and Alt+S swap shortcut
  useEffect(() => {
    const onResize = () => setNarrow(!floatingPanelsAllowed(window.innerWidth));
    const onKeyDown = (event: KeyboardEvent) => {
      if (!props.enabled || event.ctrlKey || event.metaKey || !event.altKey) return;
      if (event.code !== "KeyS" && event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      toggleSwapped();
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [props.enabled, toggleSwapped]);

  if (!enabled || hostHidden) return null;
  const byId = new Map(props.surfaces.map((surface) => [surface.id, surface] as const));
  const floated = scopeState.floated.filter((id) => byId.has(id));
  if (floated.length === 0) return null;
  const focusedId = scopeState.zOrder[scopeState.zOrder.length - 1];

  return createPortal(
    <>
      {floated.map((surfaceId, index) => (
        <FloatingPanel
          key={surfaceId}
          scope={props.scope}
          surfaceId={surfaceId}
          title={byId.get(surfaceId)?.title ?? surfaceId}
          frame={clampFloatFrame(
            scopeState.frames[surfaceId] ?? defaultFloatFrame(index, viewport()),
            viewport(),
          )}
          zIndex={60 + Math.max(0, scopeState.zOrder.indexOf(surfaceId))}
          focused={surfaceId === focusedId}
        >
          {props.renderSurface(surfaceId)}
        </FloatingPanel>
      ))}
    </>,
    document.body,
  );
}

/** Swap-sides button for the panel tab bar; Alt+S does the same. */
export function PlusSwapSidesButton() {
  const gt = useGT();
  const swapped = usePlusFloatingStore((state) => state.swapped);
  const toggleSwapped = usePlusFloatingStore((state) => state.toggleSwapped);
  return (
    <button
      type="button"
      aria-label={gt`Swap chat and workspace sides (Alt+S)`}
      aria-pressed={swapped}
      onClick={toggleSwapped}
      className="flex size-6 shrink-0 items-center justify-center rounded-(--plus-radius-control) text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <ArrowLeftRight className="size-3.5" strokeWidth={1.5} />
    </button>
  );
}

export type PlusCapsuleStatus = "running" | "waiting" | "done";

/**
 * Fullscreen status capsule: while the workspace panel is maximized the main
 * chat collapses to this pill (bottom-left, clear of the E5 topbar slot in
 * the chat header and of the composer). Clicking restores the chat column.
 */
export function PlusFullscreenCapsule(props: {
  readonly title: string;
  readonly status: PlusCapsuleStatus;
  readonly onRestore: () => void;
}) {
  const gt = useGT();
  const statusLabel =
    props.status === "running"
      ? gt`Chat running`
      : props.status === "waiting"
        ? gt`Chat waiting for you`
        : gt`Chat done`;
  return (
    <button
      type="button"
      onClick={props.onRestore}
      aria-label={gt`Return to main chat`}
      className="fixed bottom-4 left-4 z-50 flex max-w-72 items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-sm text-foreground shadow-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-safe:transition-transform motion-safe:duration-200"
    >
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          props.status === "running" && "bg-primary motion-safe:animate-pulse",
          props.status === "waiting" && "bg-destructive",
          props.status === "done" && "bg-muted-foreground",
        )}
      />
      <span className="min-w-0 truncate">{props.title}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{statusLabel}</span>
    </button>
  );
}
