import { useSyncExternalStore } from "react";
import { useGT } from "gt-react-native";
import { useMobileFlag } from "../useMobileFlag";
import type { Organization } from "@t3tools/client-runtime/plus/threadLayout";
import type { AppBarMenuItem } from "../../components/ui/AppBar.types";
let current: Organization = "default";
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
const read = () => current;
export function useOrganization() {
  const enabled = useMobileFlag("plus.mobile.threadGrouping", null);
  const mode = useSyncExternalStore(subscribe, read);
  return enabled ? mode : null;
}
export function useOrganizationMenu() {
  const mode = useOrganization();
  const gt = useGT();
  const title = gt`Organize chats`;
  const labels: Record<Organization, string> = {
    default: gt`Default`,
    project: gt`Group by project`,
    machine: gt`Group by machine`,
    status: gt`Needs attention first`,
    activity: gt`Recently active`,
    created: gt`Newest first`,
  };
  const options = Object.entries(labels).map(([id, title]) => ({
    id,
    title,
    selected: mode === id,
    onPress: () => {
      current = id as Organization;
      for (const fn of listeners) fn();
    },
  }));
  const menu: AppBarMenuItem[] =
    mode === null ? [] : [{ id: "plus-organization", title, items: options }];
  return { mode, title, menu, options };
}
