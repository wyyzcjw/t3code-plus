import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import { assistantCitationExcerpt, formatCircledOrdinal } from "@t3tools/shared/plus/citationRows";
import { parseAssistantImageCitation } from "@t3tools/shared/plus/imageCitations";
import { serializeAssistantCitation } from "@t3tools/shared/assistantCitations";
import { ImageIcon } from "lucide-react";
import type { ReactNode } from "react";
import { textDirection } from "~/textDirection";

export function resolveComposerCitationOrdinal(
  doc: ProseMirrorNode,
  targetPos: number | null,
): number {
  if (targetPos === null) return 1;
  let ordinal = 0;
  doc.descendants((node, pos) => {
    if (node.type.name === "composer-citation") {
      ordinal += 1;
      if (pos === targetPos) return false;
    }
    return true;
  });
  return Math.max(1, ordinal);
}

export function resolveStandaloneCitationReplacement(
  prompt: string,
  cursor: number,
  token: string,
): {
  readonly start: number;
  readonly text: string;
  readonly citationStart: number;
  readonly beforeNewline: boolean;
  readonly replacedBefore: string;
} {
  const before = prompt.slice(0, cursor);
  const lastNewline = before.lastIndexOf("\n");
  const currentLine = before.slice(lastNewline + 1);
  if (currentLine.trim().length === 0) {
    return {
      start: cursor,
      text: token,
      citationStart: cursor,
      beforeNewline: false,
      replacedBefore: "",
    };
  }
  const trailingSpacesMatch = /[ \t]+$/.exec(before);
  const replacedBefore = trailingSpacesMatch ? trailingSpacesMatch[0] : "";
  const start = cursor - replacedBefore.length;
  return {
    start,
    text: `\n${token}`,
    citationStart: start + 1,
    beforeNewline: true,
    replacedBefore,
  };
}

export function PlusCitationRow({
  citation,
  ordinal,
  renderSourceLink,
  commentControl,
}: {
  readonly citation: AssistantCitation;
  readonly ordinal: number;
  readonly renderSourceLink: (excerpt: string) => ReactNode;
  readonly commentControl: ReactNode;
}) {
  const imageCitation = parseAssistantImageCitation(citation);
  const excerpt = imageCitation ? imageCitation.label : assistantCitationExcerpt(citation);
  const comment = citation.comment?.trim();

  return (
    <span
      contentEditable={false}
      data-assistant-citation-chip="true"
      data-plus-citation-row="true"
      data-plus-image-citation={imageCitation ? "true" : undefined}
      data-markdown-copy={serializeAssistantCitation(citation)}
      className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 py-0.5 align-baseline text-sm leading-snug"
    >
      <span className="inline-flex min-w-0 max-w-full items-center gap-1 text-info-foreground">
        <span
          aria-hidden="true"
          className="shrink-0 font-mono text-xs font-semibold text-info-foreground select-none"
        >
          {formatCircledOrdinal(ordinal)}
        </span>
        {imageCitation ? (
          <ImageIcon aria-hidden="true" className="size-3.5 shrink-0 text-info-foreground/90" />
        ) : null}
        {renderSourceLink(excerpt)}
      </span>
      {comment ? (
        <span
          className="min-w-0 text-foreground/90 whitespace-pre-wrap break-words"
          dir={textDirection(comment)}
        >
          {comment}
        </span>
      ) : null}
      {commentControl}
    </span>
  );
}
