import { describe, expect, it } from "vite-plus/test";

import {
  isPlusEnabled,
  matchingPreset,
  mergePlusValues,
  presetValues,
  resolvePlusValue,
} from "./registry";

describe("plus registry", () => {
  it("defaults follow pixel D1-D8 decisions", () => {
    expect(isPlusEnabled(undefined, "plus.theme.chatgpt")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.privacy.noTelemetry")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.workspace.tray")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.workspace.tray.notifyOnComplete")).toBe(false);
    expect(isPlusEnabled(undefined, "plus.workspace.floatingPanels")).toBe(false);
    expect(isPlusEnabled(undefined, "plus.composer.ultracode")).toBe(false);
    expect(resolvePlusValue(undefined, "plus.usage.topbar")).toBe("rings");
    expect(isPlusEnabled(undefined, "plus.chat.contextInspector")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.usage.byAccount")).toBe(true);
    expect(isPlusEnabled(presetValues("vanilla"), "plus.usage.byAccount")).toBe(false);
    expect(isPlusEnabled(undefined, "plus.usage.accountManagement")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.mobile.unifiedEnvironments")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.mobile.chatEnhancements")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.agent.recoveryAndSafety")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.workspace.safeThreadCleanup")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.chat.citationRows")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.usage.overviewEnhancements")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.agent.antigravityPromptSuggestions")).toBe(false);
    expect(isPlusEnabled(undefined, "plus.agent.antigravityMcpReuse")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.workspace.providerOrder")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.workspace.multiRemoteMatch")).toBe(true);
    expect(isPlusEnabled(undefined, "plus.workspace.hideHostedPromptLinks")).toBe(true);
  });

  it("stored values win, invalid values fall back to defaults", () => {
    expect(isPlusEnabled({ "plus.theme.chatgpt": false }, "plus.theme.chatgpt")).toBe(false);
    expect(isPlusEnabled({ "plus.theme.chatgpt": "yes" }, "plus.theme.chatgpt")).toBe(true);
    expect(resolvePlusValue({ "plus.usage.topbar": "off" }, "plus.usage.topbar")).toBe("off");
    expect(resolvePlusValue({ "plus.usage.topbar": "capsule" }, "plus.usage.topbar")).toBe("rings");
    expect(resolvePlusValue({ "plus.usage.topbar": "both" }, "plus.usage.topbar")).toBe("rings");
  });

  it("empty record matches the full preset, vanilla turns everything off", () => {
    expect(matchingPreset(undefined)).toBe("full");
    expect(matchingPreset(presetValues("vanilla"))).toBe("vanilla");
    expect(matchingPreset(presetValues("privacy"))).toBe("privacy");
    expect(matchingPreset({ "plus.theme.chatgpt": false })).toBeNull();
  });

  it("merge keeps unknown keys for forward compatibility", () => {
    const merged = mergePlusValues({ "plus.future.thing": true }, { "plus.theme.chatgpt": false });
    expect(merged["plus.future.thing"]).toBe(true);
    expect(merged["plus.theme.chatgpt"]).toBe(false);
  });
});
