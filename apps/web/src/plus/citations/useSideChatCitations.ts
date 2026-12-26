import { PROVIDER_SEND_TURN_MAX_IMAGE_BYTES } from "@t3tools/contracts/chatAttachment";
import { prepareImageForAttachment } from "../../lib/imageCompression";
import { readResizeImageAttachments } from "../../hooks/useResizeImageAttachments";
import { addQuotedImage } from "./sideChatSelection";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { sideThreadKindOf } from "@t3tools/client-runtime/side-thread";
import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { createContext, use } from "react";
import type { AssistantCitationSourceAnchor } from "../../lib/assistantTextSelection";

import type { ComposerHandleRef } from "../../composerHandleContext";
import { type ComposerThreadTarget, useComposerDraftStore } from "../../composerDraftStore";
import { useStableCallback } from "../../hooks/useStableCallback";

import type { TerminalContextSelection } from "../../lib/terminalContext";
import { randomUUID } from "../../lib/utils";
import type { ReviewCommentContext } from "../../reviewCommentContext";
import { type RightPanelSurface, useRightPanelStore } from "../../rightPanelStore";
import { readThreadShell, useQuietThreadShell } from "../../state/entities";
import type { useSideChat } from "../../components/chat/useSideChat";

/** file, diff and terminal selections cite into the main composer or a side chat. */
export function useSideChatCitations(input: {
  readonly allowImages: boolean;
  readonly environmentId: EnvironmentId;
  readonly activeThreadRef: ScopedThreadRef | null;
  readonly composerRef: ComposerHandleRef;
  readonly composerDraftTarget: ComposerThreadTarget;

  readonly rightPanelOpen: boolean;
  readonly activeSurface: RightPanelSurface | null | undefined;
  readonly surfaces: ReadonlyArray<RightPanelSurface>;
  readonly sideChat: ReturnType<typeof useSideChat>;
  readonly sideChatDisabledReason: string | null;
  readonly onCiteAssistantImage?:
    | ((citation: AssistantCitation, sourceAnchor: AssistantCitationSourceAnchor) => boolean)
    | undefined;
}) {
  const { activeThreadRef, composerRef, environmentId, sideChat } = input;
  const activeRightPanelThreadRef =
    input.rightPanelOpen && input.activeSurface?.kind === "thread"
      ? scopeThreadRef(environmentId, input.activeSurface.threadId)
      : null;
  const activeRightPanelThreadShell = useQuietThreadShell(activeRightPanelThreadRef);
  const openSideChatTabRef = (() => {
    if (
      activeRightPanelThreadRef &&
      sideThreadKindOf(activeRightPanelThreadShell) === "side-chat"
    ) {
      return activeRightPanelThreadRef;
    }
    if (!input.rightPanelOpen) return null;
    for (let index = input.surfaces.length - 1; index >= 0; index -= 1) {
      const surface = input.surfaces[index];
      if (!surface || surface.kind !== "thread") continue;
      const candidateRef = scopeThreadRef(environmentId, surface.threadId);
      const shell = readThreadShell(candidateRef);
      if (shell !== null && sideThreadKindOf(shell) === "side-chat") return candidateRef;
    }
    return null;
  })();
  const canCiteToSideChat = sideChat.available && input.sideChatDisabledReason === null;
  const revealSideChat = (target: ScopedThreadRef) => {
    if (!activeThreadRef) return;
    useRightPanelStore.getState().openThread(activeThreadRef, target.threadId);
  };
  const citeFileExcerptToChat = useStableCallback((excerpt: ReviewCommentContext) => {
    useComposerDraftStore.getState().addReviewComment(input.composerDraftTarget, excerpt);
    composerRef.current?.focusAtEnd();
    return true;
  });
  const citeFileExcerptToSideChat = useStableCallback(
    async (excerpt: ReviewCommentContext): Promise<boolean> => {
      if (openSideChatTabRef && activeThreadRef) {
        useComposerDraftStore.getState().addReviewComment(openSideChatTabRef, excerpt);
        revealSideChat(openSideChatTabRef);
        return true;
      }
      return sideChat.openWithSelection({ reviewComment: excerpt });
    },
  );
  const citeTerminalSelectionToSideChat = useStableCallback(
    async (selection: TerminalContextSelection): Promise<boolean> => {
      if (openSideChatTabRef && activeThreadRef) {
        useComposerDraftStore.getState().addTerminalContexts(openSideChatTabRef, [
          {
            id: randomUUID(),
            threadId: openSideChatTabRef.threadId,
            createdAt: new Date().toISOString(),
            ...selection,
          },
        ]);
        revealSideChat(openSideChatTabRef);
        return true;
      }
      return sideChat.openWithSelection({ terminalContext: selection });
    },
  );
  const hasOpenSideChat = openSideChatTabRef !== null;
  return {
    citeAssistantImage: input.onCiteAssistantImage ?? null,
    appendText: (text: string) => {
      if (!openSideChatTabRef) return sideChat.openDraft(text);
      const drafts = useComposerDraftStore.getState();
      const existing = drafts.getComposerDraft(openSideChatTabRef)?.prompt;
      drafts.setPrompt(openSideChatTabRef, existing ? existing + "\n" + text : text);
      revealSideChat(openSideChatTabRef);
      return true;
    },
    image: input.allowImages
      ? async (read: () => Promise<File>, toSide: boolean) => {
          const prepared = await prepareImageForAttachment(
            await read(),
            PROVIDER_SEND_TURN_MAX_IMAGE_BYTES,
            { resize: readResizeImageAttachments() },
          );
          if (!prepared.ok) return false;
          if (!toSide) return addQuotedImage(input.composerDraftTarget, prepared.file);
          if (!canCiteToSideChat) return false;
          if (!openSideChatTabRef) return sideChat.openWithSelection({ image: prepared.file });
          const ok = addQuotedImage(openSideChatTabRef, prepared.file);
          if (ok) revealSideChat(openSideChatTabRef);
          return ok;
        }
      : null,
    terminalProps: canCiteToSideChat
      ? { onAddTerminalContextToSideChat: citeTerminalSelectionToSideChat, hasOpenSideChat }
      : {},
    fileProps: {
      onCiteExcerpt: citeFileExcerptToChat,
      ...(canCiteToSideChat
        ? { onCiteExcerptToSideChat: citeFileExcerptToSideChat, hasOpenSideChat }
        : {}),
    },
  };
}

export const CitationContext = createContext<ReturnType<typeof useSideChatCitations> | null>(null);
export const useCitations = () => use(CitationContext);
