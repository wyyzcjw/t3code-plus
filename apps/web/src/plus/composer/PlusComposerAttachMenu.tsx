// E4 `+` context menu adapted from t3code-enhancer (`usage-rings-ui.mjs`)
// as a source component; categories run the upstream attach entries.
import { T, useGT } from "gt-react";
import {
  EyeIcon,
  FileIcon,
  FolderIcon,
  GitBranchIcon,
  MonitorSmartphoneIcon,
  PlusIcon,
  WrenchIcon,
  XIcon,
  AtSignIcon,
} from "lucide-react";
import { useState } from "react";

import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../../components/ui/menu";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { composerFloatingLayerProps } from "../../components/chat/composerEventScope";
import { cn } from "../../lib/utils";
import {
  buildPlusContextCategories,
  plusContextTriggerText,
  type PlusContextCategoryId,
} from "./composer.logic";

export interface PlusAttachedChip {
  readonly id: string;
  readonly label: string;
  readonly onRemove: () => void;
}

const CATEGORY_ICONS: Readonly<Record<PlusContextCategoryId, typeof FileIcon>> = {
  files: FileIcon,
  folder: FolderIcon,
  preview: EyeIcon,
  workspace: AtSignIcon,
  "pull-request": GitBranchIcon,
  environment: MonitorSmartphoneIcon,
  skill: WrenchIcon,
};

export function PlusComposerAttachMenu(props: {
  readonly onOpenPicker: () => void;
  readonly onPickFolder?: (() => void) | undefined;
  /** Insert trigger text (`@`, `#`, `$`) at the prompt end, opening upstream search. */
  readonly onInsertTrigger: (text: string) => void;
  readonly linkedEnvironmentCount: number;
  readonly attachedChips: ReadonlyArray<PlusAttachedChip>;
  readonly disabled?: boolean;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const categories = buildPlusContextCategories({
    canPickFolder: props.onPickFolder !== undefined,
    linkedEnvironmentCount: props.linkedEnvironmentCount,
  });

  const labels: Readonly<Record<PlusContextCategoryId, { title: string; detail: string }>> = {
    files: {
      title: gt`Files or images`,
      detail: gt`Attach from this device`,
    },
    folder: {
      title: gt`Folder`,
      detail: gt`Reference a folder on this computer`,
    },
    preview: {
      title: gt`Current preview page`,
      detail: gt`Attach from the preview panel`,
    },
    workspace: {
      title: gt`Workspace file or past thread`,
      detail: gt`Search with @`,
    },
    "pull-request": {
      title: gt`Pull request`,
      detail: gt`Search with #`,
    },
    environment: {
      title: gt`Linked environment`,
      detail: gt`Mention a linked machine with @`,
    },
    skill: {
      title: gt`Skill`,
      detail: gt`Search with $`,
    },
  };

  const runCategory = (id: PlusContextCategoryId) => {
    if (id === "files") {
      props.onOpenPicker();
      return;
    }
    if (id === "folder") {
      props.onPickFolder?.();
      return;
    }
    const trigger = plusContextTriggerText(id);
    if (trigger) props.onInsertTrigger(trigger);
  };

  return (
    <Menu open={open} onOpenChange={setOpen}>
      <SharedTooltipTrigger
        render={
          <MenuTrigger
            render={
              <button
                type="button"
                disabled={props.disabled}
                onPointerDown={(event) => event.preventDefault()}
                aria-label={gt`Add context`}
                data-plus-composer-attach="true"
                className="inline-flex size-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:scale-95 disabled:pointer-events-none disabled:opacity-45 data-popup-open:bg-foreground/[0.095] data-popup-open:text-foreground dark:hover:bg-white/[0.09] dark:data-popup-open:bg-white/[0.14]"
              />
            }
          />
        }
        label={<T>Add context</T>}
      >
        <PlusIcon className="size-[17px]" strokeWidth={1.65} />
      </SharedTooltipTrigger>
      <MenuPopup align="start" className="w-72" {...composerFloatingLayerProps}>
        {categories.map((category) => {
          const Icon = CATEGORY_ICONS[category.id];
          const label = labels[category.id];
          return (
            <MenuItem
              key={category.id}
              disabled={!category.enabled}
              onClick={() => runCategory(category.id)}
              data-plus-context-category={category.id}
            >
              <Icon className="size-3.75" strokeWidth={1.5} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">{label.title}</span>
                <span className="truncate text-muted-foreground text-xs">{label.detail}</span>
              </span>
            </MenuItem>
          );
        })}
        {props.attachedChips.length > 0 ? (
          <>
            <MenuSeparator />
            <div className="px-2 pt-1 pb-1.5">
              <div className="pb-1.5 font-medium text-muted-foreground text-xs">
                <T>Attached</T>
              </div>
              <div className="flex flex-wrap gap-1">
                {props.attachedChips.map((chip) => (
                  <span
                    key={chip.id}
                    className={cn(
                      "inline-flex h-6 max-w-full items-center gap-1 rounded-md bg-input/50 ps-2 pe-1 text-xs",
                    )}
                  >
                    <span className="min-w-0 truncate">{chip.label}</span>
                    <button
                      type="button"
                      aria-label={gt`Remove ${{ label: chip.label }}`}
                      className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      onClick={chip.onRemove}
                    >
                      <XIcon aria-hidden="true" className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </MenuPopup>
    </Menu>
  );
}
