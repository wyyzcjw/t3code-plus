import { useEffect } from "react";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { createDraftSync } from "@t3tools/client-runtime/plus/draftSync";
import { connectionAtomRuntime } from "../../connection/runtime.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { composerDraftsAtom, readComposerDraft } from "../../state/composerDrafts.ts";
export function useDraftSync(
  enabled: boolean,
  ref: ScopedThreadRef,
  key: string,
  apply: { current: (text: string) => void },
) {
  const { environmentId, threadId } = ref;
  useEffect(() => {
    if (!enabled) return;
    return bind(
      { environmentId, threadId },
      {
        read: () => {
          const d = readComposerDraft(key);
          return d.records.length ? null : d.text;
        },
        apply: (text) => apply.current(text),
        subscribe: (change) => appAtomRegistry.subscribe(composerDraftsAtom, change),
      },
    );
  }, [enabled, environmentId, threadId, key, apply]);
}

const bind = createDraftSync(connectionAtomRuntime, appAtomRegistry);
