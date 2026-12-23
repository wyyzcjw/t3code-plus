import { useGT } from "gt-react";
import { EllipsisIcon } from "lucide-react";
import { useImperativeHandle, useState, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import { useComposerMenuProps } from "~/components/chat/composerEventScope";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { ComboboxTrigger } from "~/components/ui/combobox";

const row =
  "flex min-h-[36px] w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1 text-(length:--plus-draft-label-size) hover:bg-(--plus-hover) disabled:cursor-not-allowed disabled:opacity-50";

export function PlusDraftSettings({
  ref,
  checked,
  disabled,
  onChange,
  children,
}: {
  ref: Ref<{ open: () => void }>;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  const gt = useGT();
  const menu = useComposerMenuProps();
  const [open, setOpen] = useState(false);
  useImperativeHandle(ref, () => ({ open: () => flushSync(() => setOpen(true)) }), []);
  const title = gt`More settings`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={title}
        data-composer-shortcut="composer.workspace"
        data-composer-context-control
        render={
          <button
            type="button"
            className="inline-flex size-[28px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-(--plus-draft-chip) text-foreground hover:bg-(--plus-hover) data-popup-open:bg-(--plus-draft-chip)"
          />
        }
      >
        <EllipsisIcon className="size-[15px]" />
      </PopoverTrigger>
      <PopoverPopup
        keepMounted
        {...menu}
        aria-label={title}
        side="top"
        align="start"
        sideOffset={8}
        padding="none"
        variant="picker"
      >
        <div className="w-[min(276px,calc(100vw-24px))] bg-(--plus-surface) px-2.5 pt-2.5 pb-2 text-foreground">
          <div className="px-2 pt-0.5 pb-2 text-xs font-medium text-(--plus-draft-muted)">
            {title}
          </div>
          <button
            type="button"
            className={row}
            role="switch"
            aria-checked={checked}
            disabled={disabled}
            onClick={() => onChange(!checked)}
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-[15px] shrink-0"
              stroke="currentColor"
              fill="none"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12h6l5-6h5M10 12l5 6h5M17 4l3 2-3 2M17 16l3 2-3 2" />
            </svg>
            <span className="truncate">{gt({
              context: "new chat settings switch",
            })`New worktree`}</span>
            <span
              data-checked={checked}
              className="ms-auto flex h-[20px] w-[34px] shrink-0 items-center rounded-full bg-muted-foreground/30 p-0.5 transition-colors data-[checked=true]:bg-(--plus-accent)"
            >
              <span
                data-checked={checked}
                className="size-[16px] rounded-full bg-(--plus-surface) shadow-sm transition-transform data-[checked=true]:translate-x-[14px] data-[checked=true]:bg-(--plus-slider-thumb-bg)"
              />
            </span>
          </button>
          {children}
        </div>
      </PopoverPopup>
    </Popover>
  );
}

export function PlusDraftBranch({ label, disabled }: { label: string; disabled: boolean }) {
  const gt = useGT();
  return (
    <ComboboxTrigger
      render={<button type="button" className={row} />}
      disabled={disabled}
      aria-label={gt`Branch: ${{ branch: label }}`}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-[15px] shrink-0"
        stroke="currentColor"
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
      >
        <circle cx="6" cy="6" r="2.2" />
        <circle cx="18" cy="7" r="2.2" />
        <circle cx="6" cy="18" r="2.2" />
        <path d="M6 8.2v7.6M18 9.2c0 4-3 4.8-12 4.8" />
      </svg>
      <span className="shrink-0">{gt`Branch`}</span>
      <span className="ms-auto truncate text-(--plus-ink-2)">{label}</span>
      <span aria-hidden className="text-(--plus-draft-muted)">
        ›
      </span>
    </ComboboxTrigger>
  );
}
