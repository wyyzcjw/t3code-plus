import { useGT } from "gt-react";
import { ArrowLeftRight, GripVertical, PanelRightClose, Search, X } from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { useMediaQuery } from "~/hooks/useMediaQuery";
import { cn } from "~/lib/utils";

import {
  clampFloatFrame,
  defaultFloatFrame,
  FLOAT_NARROW_BREAKPOINT,
  moveFloatFrame,
  pointerOverRect,
  resizeFloatFrame,
  type FloatFrame,
  type FloatResizeDirection,
} from "./floatingLogic";
import { floatingScopeState, usePlusFloatingStore } from "./floatingStore";

// The sheet replaces the inline deck on resize, so its parent owns docking.
export function useFloatingAvailability(scope: string, enabled: boolean, sheet: boolean) {
  const wide = useMediaQuery({ min: FLOAT_NARROW_BREAKPOINT });
  const available = enabled && wide && !sheet;
  const previous = useRef({ scope, enabled });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- return floating sessions to the external panel store when the inline host disappears
  useEffect(() => {
    const wasEnabled = previous.current.scope === scope && previous.current.enabled;
    previous.current = { scope, enabled };
    if (!available && (enabled || wasEnabled)) usePlusFloatingStore.getState().dockAll(scope);
  }, [scope, enabled, available]);
  return available;
}

export const launcherCardClass =
  "group relative flex h-[88px] min-w-0 w-full flex-col items-start justify-between rounded-(--plus-radius-panel) border border-transparent bg-(--plus-bubble) py-5 ps-[min(22px,5cqi)] pe-3.5 text-start text-(length:--plus-label-size) leading-4.75 text-(--plus-ink-2) transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&>span]:max-w-full [&>kbd]:absolute [&>kbd]:end-3.5 [&>kbd]:top-5 [&>kbd]:opacity-0 hover:[&>kbd]:opacity-100 focus-visible:[&>kbd]:opacity-100";

export function PlusLauncherSearch(props: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
}) {
  const gt = useGT();
  return (
    <div className="relative mb-8">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 start-[22px] size-4 -translate-y-1/2 text-muted-foreground"
        strokeWidth={1.5}
      />
      <input
        type="search"
        value={props.value}
        onChange={(event) => props.onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
            event.stopPropagation();
            return;
          }
          if (event.key === "Escape" && !props.value) return;
          event.stopPropagation();
          if (event.key === "Enter") {
            event.preventDefault();
            props.onSubmit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            props.onChange("");
          }
        }}
        placeholder={gt`Search or enter URL`}
        aria-label={gt`Launch or jump to: surface, URL, or search`}
        className="h-[50px] w-full rounded-3xl border border-border bg-(--plus-surface) ps-12 pe-5 text-sm text-foreground shadow-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/30"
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
  readonly preview: boolean;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const setFrame = usePlusFloatingStore((state) => state.setFrame);
  const dockSurface = usePlusFloatingStore((state) => state.dockSurface);
  const raiseSurface = usePlusFloatingStore((state) => state.raiseSurface);
  const [dragFrame, setDragFrame] = useState<FloatFrame | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);
  const frame = dragFrame ?? props.frame;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- removes window drag listeners if panel unmounts mid-drag
  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
    };
  }, []);

  const startPointer = (event: ReactPointerEvent, mode: "move" | FloatResizeDirection) => {
    if (event.button !== 0) return;
    event.preventDefault();
    cleanupDragRef.current?.();
    raiseSurface(props.scope, props.surfaceId);
    const start = { x: event.clientX, y: event.clientY };
    const origin = props.frame;
    let latest = origin;
    const ownerWindow = event.currentTarget.ownerDocument.defaultView ?? window;
    const ownerDoc = event.currentTarget.ownerDocument;
    const finish = (upEvent: PointerEvent | null) => {
      ownerWindow.removeEventListener("pointermove", onMove);
      ownerWindow.removeEventListener("pointerup", onUp);
      ownerWindow.removeEventListener("pointercancel", onCancel);
      cleanupDragRef.current = null;
      setDragFrame(null);
      setFrame(props.scope, props.surfaceId, latest);
      if (mode === "move" && upEvent !== null) {
        const tabBar = ownerDoc.querySelector("[data-right-panel-tabbar]");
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
    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - start.x;
      const dy = moveEvent.clientY - start.y;
      latest =
        mode === "move"
          ? moveFloatFrame(origin, dx, dy, viewport())
          : resizeFloatFrame(origin, mode, dx, dy, viewport());
      setDragFrame(latest);
    };
    const onUp = (upEvent: PointerEvent) => finish(upEvent);
    const onCancel = () => finish(null);
    cleanupDragRef.current = () => {
      ownerWindow.removeEventListener("pointermove", onMove);
      ownerWindow.removeEventListener("pointerup", onUp);
      ownerWindow.removeEventListener("pointercancel", onCancel);
    };
    ownerWindow.addEventListener("pointermove", onMove);
    ownerWindow.addEventListener("pointerup", onUp);
    ownerWindow.addEventListener("pointercancel", onCancel);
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
        "fixed flex flex-col overflow-hidden rounded-(--plus-radius-float) border bg-background shadow-lg",
        props.focused ? "border-border shadow-xl" : "border-border opacity-95",
      )}
      style={{
        left: frame.x,
        top: frame.y,
        width: frame.width,
        height: frame.height,
        zIndex: props.zIndex,
      }}
    >
      <div className="flex h-[34px] shrink-0 items-center gap-1 border-b border-border pe-1.5 select-none">
        <div
          tabIndex={0}
          role="button"
          aria-label={gt`Move floating panel: ${{ title: props.title }}`}
          onKeyDown={onTitleKeyDown}
          onPointerDown={(event) => startPointer(event, "move")}
          className="flex h-full min-w-0 flex-1 touch-none cursor-grab items-center gap-1.5 ps-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:cursor-grabbing"
        >
          {props.preview ? (
            <GripVertical
              aria-hidden
              className="pointer-events-none size-3.5 shrink-0 text-muted-foreground/55"
            />
          ) : null}
          <span className="min-w-0 flex-1 truncate text-(length:--plus-label-size) font-medium text-foreground">
            {props.title}
          </span>
        </div>
        <button
          type="button"
          aria-label={gt`Return to main panel`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => dockSurface(props.scope, props.surfaceId)}
          className="flex size-6 shrink-0 items-center justify-center rounded-(--plus-radius-control) text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <PanelRightClose className="size-3.5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          aria-label={gt`Close floating panel and return to main panel`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => dockSurface(props.scope, props.surfaceId)}
          className="flex size-6 shrink-0 items-center justify-center rounded-(--plus-radius-control) text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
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
  readonly preview?: boolean;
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
  readonly surfaces: ReadonlyArray<FloatingDeckSurface>;
  readonly renderSurface: (surfaceId: string) => ReactNode;
}) {
  const scopeState = usePlusFloatingStore((state) => floatingScopeState(state.scopes, props.scope));
  const hostHidden = usePlusFloatingStore((state) => state.hostHidden);
  const pruneScope = usePlusFloatingStore((state) => state.pruneScope);
  const toggleSwapped = usePlusFloatingStore((state) => state.toggleSwapped);
  const liveIds = props.surfaces.map((surface) => surface.id).join("\n");

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- prunes floats whose surface was closed upstream
  useEffect(() => {
    pruneScope(props.scope, liveIds === "" ? [] : liveIds.split("\n"));
  }, [liveIds, pruneScope, props.scope]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for the Alt+S swap shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || !event.altKey) return;
      if (event.code !== "KeyS" && event.key.toLowerCase() !== "s") return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [role='textbox'], .xterm") !== null)
      ) {
        return;
      }
      event.preventDefault();
      toggleSwapped();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [toggleSwapped]);

  if (hostHidden) return null;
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
          preview={byId.get(surfaceId)?.preview === true}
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
      className="absolute bottom-4 left-4 z-50 flex h-[38px] w-[232px] max-w-[calc(100%-2rem)] items-center gap-2 rounded-full border border-border bg-background px-3.5 text-(length:--plus-label-size) font-medium text-foreground shadow-md hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-safe:transition-transform motion-safe:duration-200"
    >
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          props.status === "running" && "bg-(--plus-accent)",
          props.status === "waiting" && "bg-destructive",
          props.status === "done" && "bg-muted-foreground",
        )}
      />
      <span className="min-w-0 flex-1 truncate text-start">{props.title}</span>
      <span className="shrink-0 text-2xs font-normal text-muted-foreground">{statusLabel}</span>
    </button>
  );
}
