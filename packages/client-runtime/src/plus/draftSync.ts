import {
  PLUS_DRAFT_LIMIT,
  isPlainDraftText,
  WS_METHODS,
  type PlusDraft,
} from "@t3tools/contracts/rpc";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import type { EnvironmentRegistry } from "../connection/registry.ts";
import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcSubscriptionAtomFamily,
  runAtomCommand,
} from "../state/runtime.ts";

interface DraftPort {
  readonly read: () => string | null;
  readonly apply: (text: string) => void;
  readonly subscribe: (change: () => void) => () => void;
}

export function createDraftSync<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | R, E>,
  registry: AtomRegistry.AtomRegistry,
) {
  const stream = createEnvironmentRpcSubscriptionAtomFamily(runtime, {
    label: "plus:drafts",
    tag: WS_METHODS.plusDraftSubscribe,
    idleTtlMs: 0,
  });
  const save = createEnvironmentRpcCommand(runtime, {
    label: "plus:drafts:save",
    tag: WS_METHODS.plusDraftSave,
    concurrency: {
      mode: "serial",
      key: ({ environmentId, input }) => JSON.stringify([environmentId, input.threadId]),
    },
  });
  const acknowledged = new Map<string, PlusDraft>();
  return (ref: ScopedThreadRef, port: DraftPort) => {
    const { environmentId, threadId } = ref;
    const key = JSON.stringify([environmentId, threadId]);
    const permission = save.permissionAtom(environmentId);
    let stop: ((flushOnClose?: boolean) => void) | undefined;
    const detach = registry.subscribe(
      permission,
      (allowed) => {
        stop?.(false);
        stop = undefined;
        if (!allowed) return;
        const atom = stream({ environmentId, input: { threadId } });
        stop = bindTextDraft(
          threadId,
          port,
          (listener) =>
            registry.subscribe(
              atom,
              (result) => {
                // Live streams stay waiting between emissions, including after a valid initial snapshot.
                if (AsyncResult.isSuccess(result)) listener(result.value);
              },
              { immediate: true },
            ),
          async (input) => {
            const result = await runAtomCommand(
              registry,
              save,
              { environmentId, input },
              { reportFailure: false },
            );
            return result._tag === "Success" ? result.value : null;
          },
          acknowledged.get(key),
          (snapshot) => {
            if ((acknowledged.get(key)?.revision ?? 0) > snapshot.revision) return;
            acknowledged.delete(key);
            acknowledged.set(key, snapshot);
            if (acknowledged.size > 64) {
              const oldest = acknowledged.keys().next().value;
              if (oldest !== undefined) acknowledged.delete(oldest);
            }
          },
        );
      },
      { immediate: true },
    );
    return () => {
      detach();
      stop?.();
    };
  };
}

export function bindTextDraft(
  threadId: PlusDraft["threadId"],
  port: DraftPort,
  subscribe: (accept: (value: PlusDraft) => void) => () => void,
  save: (input: PlusDraft) => Promise<PlusDraft | null>,
  acknowledged?: PlusDraft,
  remember?: (draft: PlusDraft) => void,
) {
  const read = () => {
    const value = port.read();
    return value !== null && value.length <= PLUS_DRAFT_LIMIT && isPlainDraftText(value)
      ? value
      : null;
  };
  let local = read();
  let remote: PlusDraft | undefined;
  let pending = false;
  let conflict = false;
  let saving: string | null = null;
  let disposed = false;
  let flushOnClose = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retryDelayMs = 0;
  const cancelTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const flush = async () => {
    cancelTimer();
    if (!pending || saving !== null || !remote || local === null) return;
    const text = local;
    pending = false;
    if (text === remote.text) {
      retryDelayMs = 0;
      return;
    }
    saving = text;
    let result: PlusDraft | null;
    try {
      result = await save({ threadId, text, revision: remote.revision });
    } catch {
      result = null;
    }
    saving = null;
    if (!result) {
      if (!disposed && !conflict && local !== null && local !== remote.text) {
        pending = true;
        retryDelayMs = Math.min(retryDelayMs === 0 ? 1_000 : retryDelayMs * 2, 30_000);
        schedule();
      }
      return;
    }
    retryDelayMs = 0;
    if (result.text === text) remember?.(result);
    else if (result.revision >= remote.revision) {
      conflict = true;
      pending = false;
    }
    if (result.revision >= remote.revision) remote = result;
    if (pending) {
      if (disposed && flushOnClose) void flush();
      else schedule();
    }
  };
  function schedule() {
    if (disposed || saving !== null || !remote || (retryDelayMs > 0 && timer !== undefined)) return;
    cancelTimer();
    const delayMs = retryDelayMs || (local === "" ? 0 : 350);
    if (delayMs === 0) void flush();
    // oxlint-disable-next-line effecttsgo/global-timers -- Editor debounce and transport backoff share one cancellable timer.
    else timer = setTimeout(() => void flush(), delayMs);
  }
  const detach = port.subscribe(() => {
    if (disposed) return;
    const next = read();
    if (next === local) return;
    local = next;
    conflict = false;
    pending = next !== null;
    if (pending) schedule();
    else {
      retryDelayMs = 0;
      cancelTimer();
    }
  });
  const unsubscribe = subscribe((value) => {
    if (disposed || value.threadId !== threadId || (remote && value.revision < remote.revision))
      return;
    const previous = remote;
    remote = value;
    if (local === value.text) {
      conflict = false;
      remember?.(value);
    }
    if (conflict) return;
    if (pending || saving !== null) {
      if (saving === null && (!previous || previous.revision === value.revision)) schedule();
      else if (saving !== value.text && previous && value.revision > previous.revision) {
        // A concurrent writer won. Retain this device's edit locally until its next explicit change.
        conflict = local !== value.text;
        pending = false;
        retryDelayMs = 0;
        cancelTimer();
      }
      return;
    }
    if (
      local === null ||
      local === value.text ||
      (previous && previous.revision === value.revision)
    )
      return;
    if (!previous && acknowledged && acknowledged.revision > value.revision) return;
    if (!previous && local !== "" && local !== acknowledged?.text) {
      if (value.revision === 0) {
        pending = true;
        schedule();
      } else conflict = true;
      return;
    }
    local = value.text;
    remember?.(value);
    port.apply(local);
  });
  return (flushPending = true) => {
    if (disposed) return;
    disposed = true;
    flushOnClose = flushPending && retryDelayMs === 0;
    detach();
    unsubscribe();
    cancelTimer();
    // Flush a fresh debounced edit once, but never restart a failed write after unmount.
    if (pending && flushOnClose) void flush();
  };
}
