import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import {
  buildAssistantImageCitation,
  formatAssistantImageBadge,
} from "@t3tools/shared/plus/imageCitations";
import { useGT } from "gt-react";
import { ImageIcon } from "lucide-react";
import { createContext, use, useRef, useState, type ReactNode } from "react";

import type { AssistantCitationSourceAnchor } from "~/lib/assistantTextSelection";
import { cn } from "~/lib/utils";
import { usePlusFlag } from "../usePlusFlag";

export interface PlusAssistantImageCitationHandler {
  readonly environmentId: EnvironmentId;
  readonly onCiteAssistantImage: (
    citation: AssistantCitation,
    sourceAnchor: AssistantCitationSourceAnchor,
  ) => boolean;
}

export const PlusAssistantImageCitationContext =
  createContext<PlusAssistantImageCitationHandler | null>(null);

export function usePlusAssistantImageCitation() {
  return use(PlusAssistantImageCitationContext);
}

export function buildImageCitationFromElement(input: {
  readonly element: HTMLElement;
  readonly label: string;
  readonly reference?: string | undefined;
}): {
  readonly citation: AssistantCitation;
  readonly sourceAnchor: AssistantCitationSourceAnchor;
} | null {
  const source = input.element.closest<HTMLElement>("[data-assistant-citation-source]");
  const viewport = source?.closest<HTMLElement>("[data-assistant-citation-viewport]");
  if (!source || !viewport) return null;
  const environmentId = source.dataset.assistantCitationEnvironment;
  const threadId = source.dataset.assistantCitationThread;
  const messageId = source.dataset.assistantCitationSource;
  if (!environmentId || !threadId || !messageId) return null;

  const images = [...source.querySelectorAll<HTMLElement>("[data-plus-assistant-image]")];
  const container = input.element.closest<HTMLElement>("[data-plus-assistant-image]");
  const ordinalIndex = container ? images.indexOf(container) : -1;
  const ordinal = ordinalIndex >= 0 ? ordinalIndex + 1 : 1;

  const citation = buildAssistantImageCitation({
    environmentId: EnvironmentId.make(environmentId),
    threadId: ThreadId.make(threadId),
    messageId: MessageId.make(messageId),
    label: input.label,
    ordinal,
    ...(input.reference ? { reference: input.reference } : {}),
  });

  const doc = source.ownerDocument;
  const range = doc.createRange();
  const targetNode = container ?? input.element;
  range.selectNode(targetNode);

  const sourceRect = source.getBoundingClientRect();
  const triggerRect = input.element.getBoundingClientRect();
  const clickedAt = {
    x: Math.max(0, triggerRect.left - sourceRect.left + triggerRect.width / 2),
    y: Math.max(0, triggerRect.bottom - sourceRect.top),
  };

  return {
    citation,
    sourceAnchor: {
      source,
      range,
      viewport,
      clickedAt,
    },
  };
}

export function PlusAssistantImageWrapper(props: {
  readonly label: string;
  readonly reference?: string | undefined;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const handler = usePlusAssistantImageCitation();
  const enabled = usePlusFlag(handler?.environmentId ?? null, "plus.chat.imageCitations");
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const [ordinal, setOrdinal] = useState<number | null>(null);

  if (!enabled || !handler) {
    return <>{props.children}</>;
  }

  const resolveOrdinal = (node: HTMLSpanElement | null) => {
    containerRef.current = node;
    if (!node) return;
    const source = node.closest<HTMLElement>("[data-assistant-citation-source]");
    if (!source) {
      setOrdinal((prev) => (prev === null ? prev : null));
      return;
    }
    const all = [...source.querySelectorAll<HTMLElement>("[data-plus-assistant-image]")];
    const index = all.indexOf(node);
    const next = index >= 0 ? index + 1 : 1;
    setOrdinal((prev) => (prev === next ? prev : next));
  };

  const handleCite = (button: HTMLButtonElement) => {
    const built = buildImageCitationFromElement({
      element: button,
      label: props.label,
      reference: props.reference,
    });
    if (!built) return;
    handler.onCiteAssistantImage(built.citation, built.sourceAnchor);
  };

  const badge = ordinal !== null ? formatAssistantImageBadge(ordinal) : null;
  const label = props.label.trim() || gt`Image`;

  return (
    <span
      ref={resolveOrdinal}
      data-plus-assistant-image={ordinal !== null ? String(ordinal) : "pending"}
      className="group/plus-img relative inline-block max-w-full align-bottom"
    >
      {props.children}
      {badge !== null ? (
        <button
          type="button"
          data-plus-image-cite-badge="true"
          aria-label={gt`Cite image ${{ badge }}: ${{ label }}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            handleCite(event.currentTarget);
          }}
          className={cn(
            "absolute top-2 right-2 z-10 inline-flex min-h-6 min-w-6 cursor-pointer items-center gap-1 rounded-full border border-border/70 bg-background/85 px-2 py-0.5 text-xs font-medium text-foreground shadow-sm backdrop-blur-md transition-opacity outline-none",
            "opacity-85 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            "dark:bg-card/85",
          )}
        >
          <span aria-hidden="true" className="font-mono font-semibold text-info-foreground">
            {badge}
          </span>
          <ImageIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
        </button>
      ) : null}
    </span>
  );
}
