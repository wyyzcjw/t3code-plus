import type { ContextMenuItem } from "@t3tools/contracts/ipc";

import { appAtomRegistry } from "../../rpc/atomRegistry";
import { primaryServerSettingsAtom } from "../../state/server";
import { isPlusEnabled } from "../registry";

const SIDEBAR_MENU_ICON_BY_ID: Readonly<Record<string, string>> = {
  pin: "pin",
  unpin: "pin-off",
  snooze: "clock",
  unsnooze: "clock",
  settle: "circle-check",
  unsettle: "circle-check",
  "mark-unread": "mail-open",
  rename: "pencil",
  "regenerate-title": "refresh-cw",
  organize: "list-tree",
  group: "list-tree",
  groups: "list-tree",
  ungroup: "ungroup",
  "move-workspace": "folder",
  "turn-into-project": "folder-plus",
  "hand-off": "monitor-up",
  "continue-elsewhere": "monitor-up",
  "share-guest": "user-plus",
  "copy-thread": "message-square",
  copy: "copy",
  "copy-thread-id": "hash",
  "copy-branch": "git-branch",
  "copy-path": "folder",
  archive: "archive",
  delete: "trash",
};

export function isFrostedContextMenuEnabled(): boolean {
  try {
    const settings = appAtomRegistry.get(primaryServerSettingsAtom);
    return isPlusEnabled(settings?.plus, "plus.workspace.frostedContextMenu");
  } catch {
    return false;
  }
}

export function enrichSidebarThreadMenuItems<T extends string>(
  items: ReadonlyArray<ContextMenuItem<T>>,
  options?: { readonly isPoppedOut?: boolean },
): ReadonlyArray<ContextMenuItem<T>> {
  return items.map((item) => {
    const resolvedIcon =
      item.icon ??
      (item.id === "popout"
        ? options?.isPoppedOut
          ? "square-arrow-down-left"
          : "square-arrow-out-up-right"
        : SIDEBAR_MENU_ICON_BY_ID[item.id]);
    const children = item.children
      ? enrichSidebarThreadMenuItems(item.children, options)
      : undefined;
    return {
      ...item,
      ...(resolvedIcon ? { icon: resolvedIcon } : {}),
      ...(children ? { children } : {}),
    };
  });
}
