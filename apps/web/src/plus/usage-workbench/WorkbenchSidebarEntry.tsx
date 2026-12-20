// Sidebar entry for the S3 usage workbench. Renders nothing (zero residue)
// while plus.usage.workbench or its data-layer dependency is off.
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { GaugeIcon } from "lucide-react";

import { SidebarMenuButton, SidebarMenuItem, useSidebarMobile } from "../../components/ui/sidebar";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { usePrimarySettings } from "../../hooks/useSettings";
import { isPlusEnabled } from "../registry";

export function WorkbenchSidebarEntry() {
  const gt = useGT();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const enabled = usePrimarySettings(
    (settings) =>
      isPlusEnabled(settings.plus, "plus.usage.workbench") &&
      isPlusEnabled(settings.plus, "plus.usage.dataLayer"),
  );
  if (!enabled) return null;
  const label = gt`Usage workbench`;
  return (
    <SidebarMenuItem className="shrink-0">
      <SharedTooltipTrigger
        render={
          <SidebarMenuButton
            aria-label={label}
            size="icon"
            onClick={() => {
              if (isMobile) setOpenMobile(false);
              void navigate({ to: "/usage-workbench" });
            }}
          >
            <GaugeIcon />
          </SidebarMenuButton>
        }
        label={label}
      />
    </SidebarMenuItem>
  );
}
