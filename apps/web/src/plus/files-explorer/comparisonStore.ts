/** E8 comparison requests keyed by thread + reveal request; session-only, enhancer runtime-map precedent. M4: `createFilesExplorerRevealHandler(threadRef)` feeds E7 `onRevealInFilesExplorer` and E6 `onOpenFile` (see README). */
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useSyncExternalStore } from "react";

import { rightPanelHostRef, useRightPanelStore } from "../../rightPanelStore";
import { normalizeRelPath, type FileViewMode } from "./filesExplorer.logic";

export interface FileComparison {
  readonly path: string;
  readonly mode: FileViewMode;
  /** True once the user picked a mode; auto-fallback then stops. */
  readonly viewChosen: boolean;
  /** Scroll to the first added/deleted line once the diff renders. */
  readonly revealFirstChange: boolean;
  /** Settled patch facts; undefined until the single-file patch loads. */
  readonly hasDiff: boolean | undefined;
  readonly textDiff: boolean | undefined;
  readonly isDeleted: boolean;
}

/** Guest threads share their host's panel, so comparisons key off the host. */
function comparisonThreadKey(threadRef: ScopedThreadRef): string {
  return scopedThreadKey(rightPanelHostRef(threadRef));
}

const comparisons = new Map<string, Map<number, FileComparison>>();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getFileComparison(
  threadRef: ScopedThreadRef,
  relativePath: string | null,
  revealRequestId: number,
): FileComparison | null {
  if (relativePath === null || revealRequestId === 0) return null;
  const comparison = comparisons.get(comparisonThreadKey(threadRef))?.get(revealRequestId);
  return comparison?.path === normalizeRelPath(relativePath) ? comparison : null;
}

export function useFileComparison(
  threadRef: ScopedThreadRef,
  relativePath: string | null,
  revealRequestId: number,
): FileComparison | null {
  return useSyncExternalStore(
    subscribe,
    () => getFileComparison(threadRef, relativePath, revealRequestId),
    () => null,
  );
}

export function updateFileComparison(
  threadRef: ScopedThreadRef,
  revealRequestId: number,
  patch: Partial<FileComparison>,
): void {
  const threadKey = comparisonThreadKey(threadRef);
  const requests = comparisons.get(threadKey);
  const current = requests?.get(revealRequestId);
  if (!requests || !current) return;
  requests.set(revealRequestId, { ...current, ...patch });
  notify();
}

/**
 * Open a changed file as a temporary preview tab showing its diff.
 * A kept tab for the same file stays kept (upstream openFile rule);
 * double-click / pin keeps it via `keepChangedFile`.
 */
export function openChangedFile(
  threadRef: ScopedThreadRef,
  path: string,
  options: { readonly revealFirstChange?: boolean } = {},
): void {
  const normalized = normalizeRelPath(path);
  if (!normalized) return;
  useRightPanelStore.getState().openFile(threadRef, normalized, undefined, "preview");
  const pane = useRightPanelStore.getState().byThreadKey[comparisonThreadKey(threadRef)];
  const surface = pane?.surfaces.find((entry) => entry.id === pane.activeSurfaceId);
  if (!pane || surface?.kind !== "file" || normalizeRelPath(surface.relativePath) !== normalized)
    return;
  const threadKey = comparisonThreadKey(threadRef);
  const requests = comparisons.get(threadKey) ?? new Map<number, FileComparison>();
  // Drop requests for tabs that no longer exist so the map stays bounded.
  const live = new Set(
    pane.surfaces.filter((entry) => entry.kind === "file").map((entry) => entry.revealRequestId),
  );
  for (const id of requests.keys()) if (!live.has(id)) requests.delete(id);
  requests.set(surface.revealRequestId, {
    path: normalized,
    mode: "diff",
    viewChosen: false,
    revealFirstChange: options.revealFirstChange === true,
    hasDiff: undefined,
    textDiff: undefined,
    isDeleted: false,
  });
  comparisons.set(threadKey, requests);
  notify();
}

export function keepChangedFile(threadRef: ScopedThreadRef, path: string): void {
  useRightPanelStore.getState().keepFile(threadRef, normalizeRelPath(path));
}

/**
 * Reveal handler matching E7 `onRevealInFilesExplorer?: (path: string) => void`
 * and E6 `TurnChangesCard onOpenFile`. Opens the file preview tab on its
 * diff and scrolls to the first change.
 */
export function createFilesExplorerRevealHandler(
  threadRef: ScopedThreadRef,
): (path: string) => void {
  return (path) => openChangedFile(threadRef, path, { revealFirstChange: true });
}

export const PLUS_FILES_EXPLORER_REVEAL_EVENT = "plus:files-explorer:reveal";

export interface FilesExplorerRevealDetail {
  readonly path: string;
  readonly threadKey?: string;
}

/** Decoupled reveal for callers that cannot import this module's handler. */
export function requestFilesExplorerReveal(path: string, threadRef?: ScopedThreadRef): void {
  if (typeof window === "undefined") return;
  const detail: FilesExplorerRevealDetail = {
    path,
    ...(threadRef ? { threadKey: comparisonThreadKey(threadRef) } : {}),
  };
  window.dispatchEvent(new CustomEvent(PLUS_FILES_EXPLORER_REVEAL_EVENT, { detail }));
}

/** Mounted by the file panel wiring; returns an unsubscribe function. */
export function subscribeFilesExplorerReveal(threadRef: ScopedThreadRef): () => void {
  if (typeof window === "undefined") return () => undefined;
  const threadKey = comparisonThreadKey(threadRef);
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<FilesExplorerRevealDetail>).detail;
    if (!detail?.path) return;
    if (detail.threadKey !== undefined && detail.threadKey !== threadKey) return;
    openChangedFile(threadRef, detail.path, { revealFirstChange: true });
  };
  window.addEventListener(PLUS_FILES_EXPLORER_REVEAL_EVENT, handler);
  return () => window.removeEventListener(PLUS_FILES_EXPLORER_REVEAL_EVENT, handler);
}
