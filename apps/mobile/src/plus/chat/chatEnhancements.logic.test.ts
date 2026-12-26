import { serializeAssistantCitation } from "@t3tools/shared/assistantCitations";
import type { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { collectMobileAssistantTextSelectors } from "../../lib/assistantCitationSelection";
import {
  hasUserMessageCitations,
  splitUserMessageCitationSegments,
} from "./citationSegments.logic";
import { filterEnabledAttachmentActions, isVoiceInputButtonVisible } from "./composerControls";
import { splitQuotableMarkdownBlocks } from "./quotableMarkdownBlocks";
import { computeDeckCardPose, cycleDeckIndex } from "./stackedPhotoDeck.logic";

describe("T18 mobile chat enhancements logic", () => {
  it("extracts citeText for tables, blockquotes, and display math that assistantCitationSelection locates", () => {
    const reply = [
      "Intro paragraph.",
      "",
      "| Name | Score |",
      "| --- | --- |",
      "| Carbon | 99 |",
      "",
      "> Important architectural note with **bold** text.",
      "",
      "$$",
      "E = mc^2",
      "$$",
    ].join("\n");

    const pieces = splitQuotableMarkdownBlocks(reply);
    const blocks = pieces.filter((piece) => piece.kind === "block");
    expect(blocks.map((block) => block.blockKind)).toEqual(["table", "blockquote", "math"]);

    for (const block of blocks) {
      const selectors = collectMobileAssistantTextSelectors(reply, "0:0", block.citeText);
      expect(selectors).toHaveLength(1);
    }
  });

  it("ignores citation tokens inside fenced or inline code while splitting real citations", () => {
    const citation = serializeAssistantCitation({
      version: 1,
      environmentId: "env-1" as EnvironmentId,
      threadId: "thread-1" as ThreadId,
      messageId: "msg-1" as MessageId,
      start: 0,
      end: 11,
      text: "Hello world",
      prefix: "",
      suffix: "",
    });
    const fenced = `\`\`\`md\n${citation}\n\`\`\``;
    expect(hasUserMessageCitations(fenced)).toBe(false);

    const real = `Before\n\n${citation}\n\nAfter`;
    expect(hasUserMessageCitations(real)).toBe(true);
    expect(splitUserMessageCitationSegments(real, "seg").map((item) => item.kind)).toEqual([
      "text",
      "citation",
      "text",
    ]);
  });

  it("lands swipe deck pose at the exact next rest pose and keeps voice stop button while recording", () => {
    const completedSwipeLeft = computeDeckCardPose(1, 4, 1, -1, 200);
    const newFrontRest = computeDeckCardPose(0, 4, 0, 0, 200);
    expect(completedSwipeLeft).toEqual(newFrontRest);
    expect(cycleDeckIndex(0, 3, -1)).toBe(2);

    expect(
      isVoiceInputButtonVisible({
        chatEnhancementsEnabled: true,
        preferences: { showVoiceInputButton: false },
        phase: "idle",
      }),
    ).toBe(false);
    expect(
      isVoiceInputButtonVisible({
        chatEnhancementsEnabled: true,
        preferences: { showVoiceInputButton: false },
        phase: "recording",
      }),
    ).toBe(true);
    expect(
      filterEnabledAttachmentActions({
        chatEnhancementsEnabled: true,
        preferences: {
          showCameraAction: false,
          showPhotoLibraryAction: true,
          showFilesAction: false,
        },
        supportsFiles: true,
      }).map((item) => item.id),
    ).toEqual(["photos"]);
  });
});
