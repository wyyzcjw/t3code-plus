// E10 switch state. The sidebar spans environments, so it reads the primary
// environment's `settings.plus` record — the same record the Plus settings
// page writes — via usePrimarySettings + isPlusEnabled (S3 sidebar-entry
// precedent), not useScopedSettings.
import { usePrimarySettings } from "../../hooks/useSettings";
import { isPlusEnabled } from "../registry";
import { resolvePlusSidebarLayout, type PlusSidebarLayout } from "./sidebarSearch.logic";

export function usePlusSidebarLayout(): PlusSidebarLayout {
  const sidebarSearch = usePrimarySettings((settings) =>
    isPlusEnabled(settings.plus, "plus.workspace.sidebarSearch"),
  );
  const newChatBottom = usePrimarySettings((settings) =>
    isPlusEnabled(settings.plus, "plus.workspace.newChatBottom"),
  );
  return resolvePlusSidebarLayout({ sidebarSearch, newChatBottom });
}
