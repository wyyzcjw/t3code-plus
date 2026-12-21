// E10 new-chat entry pinned to the bottom of the sidebar (above the
// upstream footer). Click handling — including Shift+click for the current
// project — is the upstream handler passed in; this is layout only, so the
// E1 theme never carries sidebar layout CSS.
import { useGT } from "gt-react";
import { SquarePenIcon } from "lucide-react";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";

import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { cn } from "../../lib/utils";

export interface PlusNewChatBottomProps {
  readonly onNewThread: (event: ReactMouseEvent) => void;
  readonly disabled: boolean;
  readonly shortcutLabel: string | null | undefined;
  readonly inProjectShortcutLabel: string | null | undefined;
  readonly showInProjectHint: boolean;
}

export function PlusNewChatBottom({
  onNewThread,
  disabled,
  shortcutLabel,
  inProjectShortcutLabel,
  showInProjectHint,
}: PlusNewChatBottomProps) {
  const gt = useGT();
  const label = gt`New chat`;
  const tooltip: ReactNode = showInProjectHint ? (
    <span className="flex flex-col gap-0.5">
      <span>{shortcutLabel ? gt`New chat (${{ shortcut: shortcutLabel }})` : label}</span>
      <span className="text-muted-foreground">
        {inProjectShortcutLabel
          ? gt`New thread in current project: Shift+click (${{ shortcut: inProjectShortcutLabel }})`
          : gt`New thread in current project: Shift+click`}
      </span>
    </span>
  ) : shortcutLabel ? (
    gt`New chat (${{ shortcut: shortcutLabel }})`
  ) : (
    label
  );
  return (
    <div className="shrink-0 px-(--sidebar-content-inset) pt-1 pb-1">
      <SharedTooltipTrigger
        render={
          <button
            type="button"
            disabled={disabled}
            onClick={onNewThread}
            aria-label={label}
            className={cn(
              "group/new-chat flex h-9 w-full min-w-0 items-center gap-2 px-2.5 text-sm font-medium",
              "rounded-(--plus-radius-control) border border-(--plus-color-border)",
              "bg-(--plus-color-surface) text-(--plus-color-text) shadow-(--plus-shadow-1)",
              "transition-[background-color,border-color] duration-(--plus-motion-duration) ease-(--plus-motion-easing)",
              "hover:border-(--plus-color-accent) focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-(--plus-color-accent) focus-visible:outline-none",
              "disabled:pointer-events-none disabled:opacity-50",
            )}
          />
        }
        label={tooltip}
      >
        <SquarePenIcon aria-hidden className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        {shortcutLabel ? (
          <span
            aria-hidden="true"
            className="shrink-0 text-xs font-normal text-(--plus-sidebar-shortcut) opacity-0 transition-opacity duration-140 ease-in-out group-hover/new-chat:opacity-78 group-focus-visible/new-chat:opacity-78 motion-reduce:transition-none"
          >
            {shortcutLabel}
          </span>
        ) : null}
      </SharedTooltipTrigger>
    </div>
  );
}
