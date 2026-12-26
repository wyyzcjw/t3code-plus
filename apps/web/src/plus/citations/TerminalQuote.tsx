import { COMPOSER_CONTEXT_TERMINAL_TEXT_MAX_CHARS } from "@t3tools/contracts/composerContext";
import { useEffect, useState, type RefObject } from "react";
import type { TerminalContextSelection } from "../../lib/terminalContext";
import {
  SelectionActionCapsule,
  resolveSelectionActionPosition,
  type SelectionActionPoint,
} from "./SelectionActionCapsule";
export function TerminalQuote({
  mount,
  read,
  cite,
  clear,
  onAddTerminalContextToSideChat: side,
  hasOpenSideChat = false,
}: {
  mount: RefObject<HTMLDivElement | null>;
  read: RefObject<(() => TerminalContextSelection | null) | null>;
  cite: (value: TerminalContextSelection) => void;
  clear: () => void;
  onAddTerminalContextToSideChat?: (value: TerminalContextSelection) => Promise<boolean>;
  hasOpenSideChat?: boolean;
}) {
  const [quote, setQuote] = useState<{ position: SelectionActionPoint; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Ghostty owns selection and finishes updating it after mouseup.
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    let frame = 0;
    const dismiss = () => {
      cancelAnimationFrame(frame);
      setQuote(null);
    };
    const ownerWindow = root.ownerDocument.defaultView ?? window;
    const down = (event: PointerEvent) => {
      if (!(
        event.target instanceof Element && event.target.closest("[data-terminal-selection-toolbar]")
      ))
        dismiss();
    };
    const up = (event: MouseEvent) => {
      if (event.button !== 0) return;
      dismiss();
      frame = ownerWindow.requestAnimationFrame(() => {
        const selection = read.current?.();
        if (!selection) return;
        setQuote({
          text: selection.text,
          position: resolveSelectionActionPosition({
            bounds: root.getBoundingClientRect(),
            selectionRect: null,
            pointer: { x: event.clientX, y: event.clientY, avoidPointer: true },
            viewport: { width: ownerWindow.innerWidth, height: ownerWindow.innerHeight },
          }),
        });
      });
    };
    root.addEventListener("mouseup", up);
    ownerWindow.addEventListener("pointerdown", down, true);
    ownerWindow.addEventListener("keydown", dismiss);
    root.addEventListener("wheel", dismiss);
    return () => {
      ownerWindow.cancelAnimationFrame(frame);
      root.removeEventListener("mouseup", up);
      ownerWindow.removeEventListener("pointerdown", down, true);
      ownerWindow.removeEventListener("keydown", dismiss);
      root.removeEventListener("wheel", dismiss);
    };
  }, [mount, read]);
  if (!quote) return null;
  const submit = async (toSide: boolean) => {
    const selected = read.current?.();
    if (!selected || quote.text !== selected.text || busy) return;
    setBusy(true);
    let succeeded = true;
    if (toSide) {
      succeeded = Boolean(
        await (side?.(selected).then(
          (ok) => ok,
          () => false,
        ) ?? false),
      );
    } else {
      cite(selected);
    }
    setBusy(false);
    if (!succeeded) return;
    if (read.current?.()?.text === selected.text) {
      clear();
      setQuote(null);
    }
  };
  return (
    <SelectionActionCapsule
      dataAttr="data-terminal-selection-toolbar"
      position={quote.position}
      tooLong={quote.text.length > COMPOSER_CONTEXT_TERMINAL_TEXT_MAX_CHARS}
      showSideChat={!!side}
      sideChatBusy={busy}
      hasOpenSideChat={hasOpenSideChat}
      onCite={() => void submit(false)}
      onCiteToSideChat={() => void submit(true)}
      onDismiss={() => setQuote(null)}
    />
  );
}
