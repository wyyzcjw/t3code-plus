import {
  ASSISTANT_CITATION_MAX_TEXT_LENGTH,
  type AssistantCitation,
} from "@t3tools/contracts/assistantCitations";
import type { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";

import { formatCircledOrdinal } from "./citationRows.ts";

const IMAGE_CITATION_PREFIX = /^\[Image(?:\s+#(\d+))?\](?:\s+(.+))?$/;

export interface ParsedAssistantImageCitation {
  readonly ordinal: number | null;
  readonly label: string;
  readonly reference: string | null;
}

function cleanSingleLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function truncateImageText(value: string): string {
  if (value.length <= ASSISTANT_CITATION_MAX_TEXT_LENGTH) return value;
  return `${value.slice(0, Math.max(1, ASSISTANT_CITATION_MAX_TEXT_LENGTH - 1))}…`;
}

export function buildAssistantImageCitation(input: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly messageId: MessageId;
  readonly label: string;
  readonly ordinal?: number | undefined;
  readonly reference?: string | undefined;
  readonly comment?: string | undefined;
}): AssistantCitation {
  const safeLabel = cleanSingleLine(input.label) || "Image";
  const safeRef = input.reference ? cleanSingleLine(input.reference) : "";
  const badge =
    input.ordinal !== undefined && Number.isInteger(input.ordinal) && input.ordinal > 0
      ? ` #${input.ordinal}`
      : "";
  const suffix = safeRef && safeRef !== safeLabel ? ` | ${safeRef}` : "";
  const text = truncateImageText(`[Image${badge}] ${safeLabel}${suffix}`);
  const trimmedComment = input.comment?.trim();
  return {
    version: 1,
    environmentId: input.environmentId,
    threadId: input.threadId,
    messageId: input.messageId,
    text,
    ...(trimmedComment ? { comment: trimmedComment } : {}),
    start: 0,
    end: text.length,
    prefix: "",
    suffix: "",
  };
}

export function parseAssistantImageCitation(
  citation: Pick<AssistantCitation, "text">,
): ParsedAssistantImageCitation | null {
  const match = IMAGE_CITATION_PREFIX.exec(citation.text.trim());
  if (!match) return null;
  const rawOrdinal = match[1];
  const ordinal = rawOrdinal ? Number(rawOrdinal) : null;
  const body = (match[2] ?? "").trim();
  if (!body) {
    return {
      ordinal: ordinal !== null && Number.isFinite(ordinal) && ordinal > 0 ? ordinal : null,
      label: "Image",
      reference: null,
    };
  }
  const separatorIndex = body.indexOf(" | ");
  const label = separatorIndex === -1 ? body : body.slice(0, separatorIndex).trim();
  const reference = separatorIndex === -1 ? null : body.slice(separatorIndex + 3).trim() || null;
  return {
    ordinal: ordinal !== null && Number.isFinite(ordinal) && ordinal > 0 ? ordinal : null,
    label: label || "Image",
    reference,
  };
}

export function isAssistantImageCitation(citation: Pick<AssistantCitation, "text">): boolean {
  return parseAssistantImageCitation(citation) !== null;
}

export function formatAssistantImageBadge(ordinal: number): string {
  return formatCircledOrdinal(ordinal);
}
