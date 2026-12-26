import type { ComposerThreadTarget } from "../../composerDraftStore";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";

import { randomUUID } from "~/lib/utils";
import type { TerminalContextSelection } from "~/lib/terminalContext";
import type { ReviewCommentContext } from "~/reviewCommentContext";
import { useComposerDraftStore } from "../../composerDraftStore";

/** File, diff and terminal selections start a side chat with a quote chip. */
export type SideChatSelection =
  | { readonly image: File }
  | { readonly reviewComment: ReviewCommentContext }
  | { readonly terminalContext: TerminalContextSelection };

export function seedSideChatSelection(
  targetRef: ScopedThreadRef,
  targetThreadId: ThreadId,
  selection: SideChatSelection | undefined,
): void {
  if (!selection) return;
  const drafts = useComposerDraftStore.getState();
  if ("image" in selection) {
    addQuotedImage(targetRef, selection.image);
    return;
  }
  if ("reviewComment" in selection) {
    drafts.addReviewComment(targetRef, selection.reviewComment);
    return;
  }
  drafts.addTerminalContexts(targetRef, [
    {
      id: randomUUID(),
      threadId: targetThreadId,
      createdAt: new Date().toISOString(),
      ...selection.terminalContext,
    },
  ]);
}

export function addQuotedImage(target: ComposerThreadTarget, file: File) {
  const drafts = useComposerDraftStore.getState();
  const images = drafts.getComposerDraft(target)?.images ?? [];
  let index = images.length + 1;
  while (images.some((image) => image.name.startsWith("#" + index + " "))) index++;
  const previewUrl = URL.createObjectURL(file);
  const added = drafts.addImage(target, {
    id: randomUUID(),
    name: "#" + index + " " + file.name,
    file,
    mimeType: file.type,
    sizeBytes: file.size,
    type: "image",
    previewUrl,
  });
  if (!added) URL.revokeObjectURL(previewUrl);
  return added;
}
