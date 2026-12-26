import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { T, useMessages } from "gt-react";
import { usePlusFlag } from "../../plus/usePlusFlag";
import {
  getClientSettings,
  updateClientSettings,
  useClientSettings,
} from "../../hooks/useSettings";
import { MenuCheckboxItem, MenuGroup, MenuGroupLabel, MenuItem, MenuSeparator } from "../ui/menu";
import {
  isDefaultThreadDetailsOrder,
  isDefaultThreadDetailsVisibility,
  resolveThreadDetailsOrder,
  resolveThreadDetailsVisibility,
  RESET_THREAD_DETAILS_ITEMS,
  setThreadDetailsItem,
  PLUS_THREAD_DETAILS_ITEMS,
  THREAD_DETAILS_ITEMS,
} from "./threadDetailsItems";

export function useThreadDetailsItems(environmentId?: EnvironmentId | null) {
  const connectors = usePlusFlag(environmentId, PLUS_THREAD_DETAILS_ITEMS.connectors ?? "");
  return THREAD_DETAILS_ITEMS.filter((item) => item.id !== "connectors" || connectors);
}

/** Menu body that shows and hides thread details items. The card's context menu and Settings share it. */
export function ThreadDetailsItemsMenuItems(props: { environmentId?: EnvironmentId | null }) {
  const items = useThreadDetailsItems(props.environmentId);
  const visibility = useClientSettings(resolveThreadDetailsVisibility);
  const order = useClientSettings(resolveThreadDetailsOrder);
  const m = useMessages();
  return (
    <>
      <MenuGroup>
        <MenuGroupLabel>
          <T>Show in thread details</T>
        </MenuGroupLabel>
        {items.map((item) => (
          <MenuCheckboxItem
            key={item.id}
            checked={visibility[item.id]}
            onCheckedChange={(checked) =>
              updateClientSettings({
                threadDetailsItems: setThreadDetailsItem(getClientSettings(), item, checked),
              })
            }
          >
            {m(item.label)}
          </MenuCheckboxItem>
        ))}
      </MenuGroup>
      <MenuSeparator />
      <MenuItem
        disabled={
          isDefaultThreadDetailsVisibility(visibility) && isDefaultThreadDetailsOrder(order)
        }
        onClick={() => updateClientSettings(RESET_THREAD_DETAILS_ITEMS)}
      >
        <T>Reset to default</T>
      </MenuItem>
    </>
  );
}
