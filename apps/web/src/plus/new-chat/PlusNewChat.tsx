import { useGT } from "gt-react";
import { CircleXIcon, LaptopMinimalIcon } from "lucide-react";
import type { ReactNode } from "react";
import { isTriagePrompt } from "@t3tools/shared/triagePrompt";
import { useComposerDraftStore, type DraftId } from "~/composerDraftStore";
import { TriageDraftHero } from "~/components/chat/TriageDraftHero";

export function PlusNewChatHero({
  project,
  group,
  draftId,
  machineLabel,
  serverVersion,
}: {
  project: string | null;
  group: string | null;
  draftId: DraftId | null;
  machineLabel: string | null;
  serverVersion: string | null;
}) {
  const gt = useGT();
  const triage = useComposerDraftStore((store) =>
    !project && draftId ? isTriagePrompt(store.getComposerDraft(draftId)?.prompt ?? "") : false,
  );
  const slot = "\uE000";
  const [before, after] = gt`What should we build in ${{ project: slot }}?`.split(slot);
  return (
    <div className="flex min-h-0 flex-1 select-none flex-col items-center justify-center gap-3 overflow-hidden px-6 pt-6 pb-8 [@media(max-height:28rem)]:invisible">
      {triage ? (
        <TriageDraftHero machineLabel={machineLabel} serverVersion={serverVersion} />
      ) : (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 48 48"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-[44px] shrink-0 text-(--plus-draft-icon) opacity-75"
          >
            <path d="M16.2 35.8h15.6c4.6 0 8.2-3.4 8.2-7.8 0-3.7-2.6-6.8-6.1-7.6-.8-5.1-5.1-8.9-10.4-8.9-5.8 0-10.5 4.7-10.5 10.5 0 .4 0 .8.1 1.2-3 .9-5.1 3.6-5.1 6.8 0 3.2 2.4 5.8 5.6 5.8h2.6Z" />
            <path d="M18.8 22.8 22.2 26l-3.4 3.2M24.8 29.2h4.4" />
          </svg>
          <h1 className="max-w-full text-center font-normal text-(length:--plus-draft-heading-size) text-foreground leading-snug tracking-tight">
            {project ? (
              <>
                {before}
                <button
                  type="button"
                  className="pointer-events-auto max-w-full cursor-pointer truncate border-b border-dotted border-muted-foreground px-0.5 align-bottom hover:border-solid hover:border-current"
                  onClick={(event) =>
                    event.currentTarget
                      .closest("[data-chat-composer-overlay]")
                      ?.querySelector<HTMLElement>("[data-draft-project-trigger]")
                      ?.click()
                  }
                >
                  {project}
                </button>
                {after}
              </>
            ) : (
              gt`What should we build?`
            )}
          </h1>
          {group && (
            <p className="max-w-full truncate text-(length:--plus-draft-label-size) text-muted-foreground">{gt`In group ${{ name: group }}`}</p>
          )}
        </>
      )}
    </div>
  );
}

export function PlusLocalMachine() {
  const gt = useGT();
  return (
    <span className="inline-flex h-[30px] min-w-0 items-center gap-1.5 px-2.5 font-medium text-(length:--plus-draft-label-size) text-foreground">
      <LaptopMinimalIcon aria-hidden className="size-[15px] shrink-0" />
      <span className="truncate">{gt`This computer`}</span>
    </span>
  );
}

export function PlusProjectChoice({
  selected,
  children,
  onClear,
}: {
  selected: boolean;
  children: ReactNode;
  onClear: (() => void) | undefined;
}) {
  const gt = useGT();
  return (
    <div
      className={
        selected
          ? "flex h-[30px] min-w-0 max-w-[min(240px,45%)] items-center gap-1.5 rounded-full bg-(--plus-draft-chip) px-2 font-medium text-(length:--plus-draft-label-size) text-foreground"
          : "flex h-[30px] min-w-0 items-center gap-1.5 rounded-full px-2.5 text-(length:--plus-draft-label-size) text-(--plus-draft-muted) hover:bg-accent hover:text-foreground"
      }
    >
      {onClear && (
        <button
          type="button"
          aria-label={gt`New thread without a project`}
          onClick={onClear}
          className="shrink-0 cursor-pointer rounded-full text-muted-foreground hover:text-foreground"
        >
          <CircleXIcon className="size-[14px] fill-current stroke-background" />
        </button>
      )}
      {children}
    </div>
  );
}
