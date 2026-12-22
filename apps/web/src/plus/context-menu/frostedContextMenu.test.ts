import { describe, expect, it } from "vite-plus/test";

import { buildSidebarThreadMenuItems } from "../../components/threadActionMenu.logic";
import { enrichSidebarThreadMenuItems } from "./frostedContextMenu";

describe("T27 frosted sidebar context menu enrichment", () => {
  it("attaches icons to sidebar thread menu items and submenus", () => {
    const base = buildSidebarThreadMenuItems({
      canOperate: true,
      canPopout: true,
      isPoppedOut: false,
      branch: "main",
      isPinned: false,
      isSettled: false,
      isSnoozed: false,
      canSnoozeNow: true,
      isRegeneratingTitle: false,
      isRunning: false,
      hasCompletedRun: true,
      supports: {
        settlement: true,
        snooze: true,
        pinning: true,
        titleRegeneration: true,
      },
      snoozePresets: [],
      confirmsDelete: true,
    });

    const enriched = enrichSidebarThreadMenuItems(base, { isPoppedOut: false });
    const byId = new Map(enriched.map((item) => [item.id, item] as const));

    expect(byId.get("pin")?.icon).toBe("pin");
    expect(byId.get("popout")?.icon).toBe("square-arrow-out-up-right");
    expect(byId.get("copy")?.icon).toBe("copy");
    expect(byId.get("copy")?.children?.find((child) => child.id === "copy-branch")?.icon).toBe(
      "git-branch",
    );
    expect(byId.get("delete")?.icon).toBe("trash");

    const poppedOut = enrichSidebarThreadMenuItems(base, { isPoppedOut: true });
    expect(poppedOut.find((item) => item.id === "popout")?.icon).toBe("square-arrow-down-left");
  });
});
