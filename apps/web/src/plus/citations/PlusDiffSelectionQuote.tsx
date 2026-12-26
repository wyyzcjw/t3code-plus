import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useState } from "react";

import { type DraftId, useComposerDraftStore } from "~/composerDraftStore";
import type { ReviewCommentContext } from "~/reviewCommentContext";
import { DiffSelectionToolbar } from "./DiffSelectionToolbar";

export interface PlusDiffCiteProps {
  onCiteExcerpt?: ((excerpt: ReviewCommentContext) => boolean | void) | undefined;
  onCiteExcerptToSideChat?:
    | ((excerpt: ReviewCommentContext) => boolean | Promise<boolean>)
    | undefined;
  hasOpenSideChat?: boolean | undefined;
}

// Must render as a direct child of the diff viewport; the parent element is the selection scope.
export function PlusDiffSelectionQuote({
  composerDraftTarget,
  visible,
  knownFilePaths,
  onCiteExcerpt,
  onCiteExcerptToSideChat,
  hasOpenSideChat = false,
}: PlusDiffCiteProps & {
  composerDraftTarget: ScopedThreadRef | DraftId;
  visible: boolean;
  knownFilePaths: readonly string[];
}) {
  const [viewport, setViewport] = useState<HTMLElement | null>(null);
  const cite = (excerpt: ReviewCommentContext) => {
    if (onCiteExcerpt) return onCiteExcerpt(excerpt);
    useComposerDraftStore.getState().addReviewComment(composerDraftTarget, excerpt);
    return true;
  };
  return (
    <>
      <span hidden ref={(node) => setViewport(node?.parentElement ?? null)} />
      <DiffSelectionToolbar
        viewport={viewport}
        knownFilePaths={knownFilePaths}
        disabled={!visible}
        onCite={cite}
        {...(onCiteExcerptToSideChat
          ? { onCiteToSideChat: onCiteExcerptToSideChat, hasOpenSideChat }
          : {})}
      />
    </>
  );
}
