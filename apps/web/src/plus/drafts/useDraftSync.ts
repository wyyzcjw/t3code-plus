import { useEffect } from "react";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { createDraftSync } from "@t3tools/client-runtime/plus/draftSync";
import { connectionAtomRuntime } from "../../connection/runtime";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { composerDraftHasNonPromptContent, useComposerDraftStore } from "../../composerDraftStore";
export function useDraftSync(enabled: boolean, target: ScopedThreadRef | string) {
  const environmentId = typeof target === "string" ? null : target.environmentId;
  const threadId = typeof target === "string" ? null : target.threadId;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Bind only the mounted server thread to the shared draft stream.
  useEffect(() => {
    if (!enabled || !environmentId || !threadId) return;
    const ref = { environmentId, threadId };
    return bind(ref, {
      read: () => {
        const draft = useComposerDraftStore.getState().getComposerDraft(ref);
        return composerDraftHasNonPromptContent(draft) ? null : (draft?.prompt ?? "");
      },
      apply: (text) => useComposerDraftStore.getState().setPrompt(ref, text),
      subscribe: (change) => useComposerDraftStore.subscribe(change),
    });
  }, [enabled, environmentId, threadId]);
}

const bind = createDraftSync(connectionAtomRuntime, appAtomRegistry);
