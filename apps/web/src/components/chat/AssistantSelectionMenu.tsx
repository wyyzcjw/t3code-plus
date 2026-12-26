import { useGT } from "gt-react";
import { MessagesSquareIcon, QuoteIcon, Volume2Icon } from "lucide-react";
import { Button } from "../ui/button";
import { use, type ComponentPropsWithRef, type MouseEventHandler, type Ref } from "react";
import { HiddenThreadContext } from "./backgroundThread";
import type { useCitations } from "../../plus/citations/useSideChatCitations";

export function AssistantSelectionMenu({
  ref,
  className = "fixed",
  onBlur,
  onKeyUp,
  citeButtonRef,
  tooLong,
  onCite,
  onAskInSideChat,
  onRead,
  dismiss,
  citations,
}: Pick<ComponentPropsWithRef<"div">, "ref" | "className" | "onBlur" | "onKeyUp"> & {
  citeButtonRef?: Ref<HTMLButtonElement>;
  tooLong: boolean;
  onCite: MouseEventHandler<HTMLButtonElement> | undefined;
  onAskInSideChat: (() => void) | undefined;
  onRead?: (() => void) | undefined;
  dismiss: () => void;
  /** Plus T5 unified citations: capsule styling + side chat label. */
  citations?: ReturnType<typeof useCitations> | undefined;
}) {
  const hiddenThread = use(HiddenThreadContext);
  const gt = useGT();
  return (
    <div
      ref={ref}
      onBlur={onBlur}
      onKeyUp={onKeyUp}
      role="toolbar"
      tabIndex={-1}
      aria-label={gt`Selection actions`}
      className={
        citations
          ? `${className} surface-glass z-50 inline-flex max-w-[calc(100vw-1rem)] items-center rounded-full border border-border/60 p-0.5 whitespace-nowrap text-foreground shadow-sm before:rounded-full`
          : `${className} z-50 flex flex-wrap gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg`
      }
      onPointerDown={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          dismiss();
        }
      }}
    >
      {onCite ? (
        <Button
          ref={citeButtonRef}
          type="button"
          size={citations ? "xs" : "sm"}
          variant="ghost"
          disabled={tooLong}
          data-assistant-cite-action={hiddenThread ? undefined : tooLong ? "disabled" : "enabled"}
          aria-label={tooLong ? gt`Selection is too long to cite` : gt`Cite selection in composer`}
          onClick={onCite}
        >
          <QuoteIcon aria-hidden="true" />
          {tooLong
            ? gt`Shorten selection`
            : gt({ context: "verb, button that quotes the selected text" })`Cite`}
        </Button>
      ) : null}
      {citations && onAskInSideChat && onCite ? (
        <span aria-hidden className="mx-0.5 h-3.5 w-px shrink-0 bg-border/70" />
      ) : null}
      {onAskInSideChat ? (
        <Button
          type="button"
          size={citations ? "xs" : "sm"}
          variant="ghost"
          disabled={tooLong}
          onClick={onAskInSideChat}
        >
          <MessagesSquareIcon aria-hidden="true" />
          {citations?.terminalProps.hasOpenSideChat ? gt`Add to side chat` : gt`Ask in side chat`}
        </Button>
      ) : null}
      {onRead ? (
        <Button type="button" size={citations ? "xs" : "sm"} variant="ghost" onClick={onRead}>
          <Volume2Icon aria-hidden="true" />
          {gt`Read from here`}
        </Button>
      ) : null}
    </div>
  );
}
