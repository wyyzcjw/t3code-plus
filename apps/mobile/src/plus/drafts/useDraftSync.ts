import { useEffect } from "react";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { createDraftSync } from "@t3tools/client-runtime/plus/draftSync";
import { connectionAtomRuntime } from "../../connection/runtime";
import { appAtomRegistry } from "../../state/atom-registry";
import {
  composerDraftsAtom,
  getComposerDraftSnapshot,
  setComposerDraftText,
} from "../../state/use-composer-drafts";
export function useDraftSync(enabled: boolean, ref: ScopedThreadRef, key: string) {
  const { environmentId, threadId } = ref;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Bind the native draft store to the active server thread.
  useEffect(() => {
    if (!enabled) return;
    return bind(
      { environmentId, threadId },
      {
        read: () => {
          const d = getComposerDraftSnapshot(key);
          return d.attachments.length || d.context?.records.length ? null : d.text;
        },
        apply: (text) => setComposerDraftText(key, text),
        subscribe: (change) => appAtomRegistry.subscribe(composerDraftsAtom, change),
      },
    );
  }, [enabled, environmentId, threadId, key]);
}

const bind = createDraftSync(connectionAtomRuntime, appAtomRegistry);
