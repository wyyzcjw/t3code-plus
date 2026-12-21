import { markdownMathRanges } from "@t3tools/shared/markdownMath";
import { parseMarkdownDocument, type MarkdownNode } from "../../lib/markdownDocument";

export type QuotableBlockKind = "table" | "blockquote" | "math";

export type QuotableMarkdownPiece =
  | {
      readonly kind: "prose";
      readonly start: number;
      readonly markdown: string;
    }
  | {
      readonly kind: "block";
      readonly blockKind: QuotableBlockKind;
      readonly start: number;
      readonly markdown: string;
      readonly citeText: string;
      readonly plainText: string;
    };

function renderedNodeText(node: MarkdownNode, restoreMath: (value: string) => string): string {
  if (
    node.type === "definition" ||
    node.type === "image" ||
    node.type === "imageReference" ||
    node.type === "html" ||
    (node.type === "code" && node.lang === "mermaid")
  ) {
    return "";
  }
  if ("value" in node) return restoreMath(node.value);
  if ("children" in node) {
    const inline =
      node.type === "paragraph" ||
      node.type === "heading" ||
      node.type === "link" ||
      node.type === "linkReference" ||
      node.type === "emphasis" ||
      node.type === "strong" ||
      node.type === "delete" ||
      node.type === "tableCell";
    return node.children
      .map((child) => renderedNodeText(child, restoreMath))
      .filter((text) => text.length > 0)
      .join(inline ? "" : "\n");
  }
  return node.type === "break" ? "\n" : "";
}

/**
 * Matches `assistantCitationSelection.ts` so `collectMobileAssistantTextSelectors` locates
 * quoted tables, blockquotes, and display math blocks reliably.
 */
export function extractBlockCitationText(markdown: string): string {
  const formulas = markdownMathRanges(markdown);
  let marker = "\ue000t3math";
  while (markdown.includes(marker)) marker += "_";
  const tokens = formulas.map((_, index) => `${marker}${index}\ue001`);
  let cursor = 0;
  let prose = "";
  for (const [index, formula] of formulas.entries()) {
    prose += markdown.slice(cursor, formula.start) + tokens[index];
    cursor = formula.end;
  }
  prose += markdown.slice(cursor);
  return renderedNodeText(parseMarkdownDocument(prose), (value) =>
    value.replace(new RegExp(`${marker}(\\d+)\ue001`, "g"), (_, index: string) => {
      const formula = formulas[Number(index)]!;
      const tex = formula.tex.trim();
      return formula.display ? `\\[\n${tex}\n\\]` : `\\(${tex}\\)`;
    }),
  ).trim();
}

export function extractBlockPlainText(markdown: string): string {
  const formulas = markdownMathRanges(markdown);
  if (formulas.length === 1 && formulas[0]!.display) {
    const before = markdown.slice(0, formulas[0]!.start).trim();
    const after = markdown.slice(formulas[0]!.end).trim();
    if (!before && !after) return formulas[0]!.tex.trim();
  }
  return extractBlockCitationText(markdown);
}

interface RawBlockSpan {
  readonly blockKind: QuotableBlockKind;
  readonly start: number;
  readonly end: number;
}

function isStandaloneLineRange(markdown: string, start: number, end: number): boolean {
  let lineStart = start;
  while (lineStart > 0 && markdown[lineStart - 1] !== "\n") {
    if (markdown[lineStart - 1] !== " " && markdown[lineStart - 1] !== "\t") return false;
    lineStart -= 1;
  }
  let lineEnd = end;
  while (lineEnd < markdown.length && markdown[lineEnd] !== "\n" && markdown[lineEnd] !== "\r") {
    if (markdown[lineEnd] !== " " && markdown[lineEnd] !== "\t") return false;
    lineEnd += 1;
  }
  return true;
}

/**
 * Splits a markdown segment into regular prose and standalone top-level tables, blockquotes,
 * and display math blocks so each block can show a native long-press menu with Cite first.
 * Fenced code blocks stay inside prose because `EnrichedMarkdownText`'s `renderers.code`
 * already wraps every fenced code block in `HighlightedCodeBlock`.
 */
export function splitQuotableMarkdownBlocks(
  markdown: string,
): ReadonlyArray<QuotableMarkdownPiece> {
  if (
    !markdown.includes("|") &&
    !markdown.includes(">") &&
    !markdown.includes("$$") &&
    !markdown.includes("\\[")
  ) {
    return [{ kind: "prose", start: 0, markdown }];
  }

  const ast = parseMarkdownDocument(markdown);
  const spans: RawBlockSpan[] = [];

  for (const child of ast.children) {
    if (child.type === "table" || child.type === "blockquote") {
      const start = child.position?.start.offset;
      const end = child.position?.end.offset;
      if (typeof start === "number" && typeof end === "number" && end > start) {
        spans.push({ blockKind: child.type, start, end });
      }
    }
  }

  for (const formula of markdownMathRanges(markdown)) {
    if (!formula.display) continue;
    if (!isStandaloneLineRange(markdown, formula.start, formula.end)) continue;
    const overlapsExisting = spans.some(
      (span) => formula.start < span.end && formula.end > span.start,
    );
    if (!overlapsExisting) {
      spans.push({ blockKind: "math", start: formula.start, end: formula.end });
    }
  }

  if (spans.length === 0) {
    return [{ kind: "prose", start: 0, markdown }];
  }

  spans.sort((a, b) => a.start - b.start);

  const pieces: QuotableMarkdownPiece[] = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start < cursor) continue;
    if (span.start > cursor) {
      const before = markdown.slice(cursor, span.start);
      if (before.trim().length > 0) {
        pieces.push({ kind: "prose", start: cursor, markdown: before });
      }
    }
    const blockMarkdown = markdown.slice(span.start, span.end);
    const citeText = extractBlockCitationText(blockMarkdown);
    if (citeText.length > 0) {
      pieces.push({
        kind: "block",
        blockKind: span.blockKind,
        start: span.start,
        markdown: blockMarkdown,
        citeText,
        plainText: extractBlockPlainText(blockMarkdown),
      });
    } else {
      pieces.push({ kind: "prose", start: span.start, markdown: blockMarkdown });
    }
    cursor = span.end;
  }

  if (cursor < markdown.length) {
    const tail = markdown.slice(cursor);
    if (tail.trim().length > 0) {
      pieces.push({ kind: "prose", start: cursor, markdown: tail });
    }
  }

  return pieces.length > 0 ? pieces : [{ kind: "prose", start: 0, markdown }];
}
