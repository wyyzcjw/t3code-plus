import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";

const CIRCLED_ONE_CODE_POINT = 0x2460;

export function formatCircledOrdinal(oneBasedIndex: number): string {
  const index = Math.max(1, Math.floor(oneBasedIndex));
  if (index <= 20) {
    return String.fromCodePoint(CIRCLED_ONE_CODE_POINT + index - 1);
  }
  return `(${index})`;
}

export function assistantCitationExcerpt(
  citation: Pick<AssistantCitation, "text">,
  maxLength = 64,
): string {
  const preview = citation.text.replace(/\s+/g, " ").trim();
  if (preview.length <= maxLength) return preview;
  let end = maxLength;
  const previous = preview.charCodeAt(end - 1);
  const next = preview.charCodeAt(end);
  if (previous >= 0xd800 && previous <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) {
    end -= 1;
  }
  return `${preview.slice(0, end)}…`;
}

export interface StandaloneCitationInsertionResult {
  readonly text: string;
  readonly caret: number;
  readonly insertedLeadingNewline: boolean;
  readonly trimmedTrailingSpaces: string;
}

export function buildStandaloneCitationInsertion(input: {
  readonly text: string;
  readonly caret: number;
  readonly token: string;
}): StandaloneCitationInsertionResult {
  const clampedCaret = Math.max(0, Math.min(input.caret, input.text.length));
  const before = input.text.slice(0, clampedCaret);
  const after = input.text.slice(clampedCaret);
  const lastNewlineIndex = before.lastIndexOf("\n");
  const currentLineBeforeCaret = before.slice(lastNewlineIndex + 1);
  const hasNonEmptyLineContent = currentLineBeforeCaret.trim().length > 0;

  if (!hasNonEmptyLineContent) {
    const suffix = after.length > 0 && !after.startsWith("\n") ? "\n" : "";
    const nextText = `${before}${input.token}${suffix}${after}`;
    return {
      text: nextText,
      caret: before.length + input.token.length + suffix.length,
      insertedLeadingNewline: false,
      trimmedTrailingSpaces: "",
    };
  }

  const trailingMatch = /[ \t]+$/.exec(before);
  const trimmedTrailingSpaces = trailingMatch ? trailingMatch[0] : "";
  const trimmedBefore = trimmedTrailingSpaces
    ? before.slice(0, before.length - trimmedTrailingSpaces.length)
    : before;
  const suffix = after.length > 0 && !after.startsWith("\n") ? "\n" : "";
  const nextText = `${trimmedBefore}\n${input.token}${suffix}${after}`;
  return {
    text: nextText,
    caret: trimmedBefore.length + 1 + input.token.length + suffix.length,
    insertedLeadingNewline: true,
    trimmedTrailingSpaces,
  };
}
