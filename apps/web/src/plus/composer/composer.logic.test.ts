import { describe, expect, it } from "vite-plus/test";

import {
  applyProviderOrder,
  buildEffortSliderSteps,
  buildPlusContextCategories,
  buildSpeedTiers,
  classifySpeedTier,
  effortSliderIndex,
  effortStepAtIndex,
  isHighPermission,
  moveProviderOrder,
  permissionTone,
  plusContextTriggerText,
  requiresPermissionConfirmation,
  resolveDefaultEffortIndex,
  resolveDefaultSpeedTier,
  resolvePermissionNotice,
  resolvePlusComposerLayout,
  shouldShowUltracode,
} from "./composer.logic";

describe("plus composer permissions", () => {
  it("only auto and full-access are high permission", () => {
    expect(isHighPermission("approval-required")).toBe(false);
    expect(isHighPermission("auto-accept-edits")).toBe(false);
    expect(isHighPermission("auto")).toBe(true);
    expect(isHighPermission("full-access")).toBe(true);
    expect(permissionTone("full-access")).toBe("danger");
    expect(permissionTone("auto")).toBe("warning");
    expect(permissionTone("approval-required")).toBe("normal");
  });

  it("escalating into high permission confirms, de-escalating does not", () => {
    expect(requiresPermissionConfirmation("approval-required", "full-access")).toBe(true);
    expect(requiresPermissionConfirmation("auto-accept-edits", "auto")).toBe(true);
    expect(requiresPermissionConfirmation("auto", "full-access")).toBe(true);
    expect(requiresPermissionConfirmation("full-access", "approval-required")).toBe(false);
    expect(requiresPermissionConfirmation("approval-required", "auto-accept-edits")).toBe(false);
    expect(requiresPermissionConfirmation("full-access", "full-access")).toBe(false);
  });

  it("a new draft on a high default is called out, not silently inherited", () => {
    expect(
      resolvePermissionNotice({ mode: "full-access", defaultMode: "full-access", isDraft: true }),
    ).toBe("high-from-default");
    expect(
      resolvePermissionNotice({
        mode: "full-access",
        defaultMode: "approval-required",
        isDraft: true,
      }),
    ).toBe("high-override");
    expect(
      resolvePermissionNotice({
        mode: "approval-required",
        defaultMode: "approval-required",
        isDraft: true,
      }),
    ).toBeNull();
  });
});

describe("plus composer effort slider", () => {
  const options = [
    { id: "low", label: "Low" },
    { id: "medium", label: "Medium", isDefault: true },
    { id: "high", label: "High" },
    { id: "ultrathink", label: "Ultrathink" },
  ];

  it("excludes prompt-injected levels so the highest selectable level sits at the end", () => {
    const steps = buildEffortSliderSteps({ options, promptInjectedValues: ["ultrathink"] });
    expect(steps.map((step) => step.id)).toEqual(["low", "medium", "high"]);
    expect(effortStepAtIndex(steps, 99, 1)?.id).toBe("high");
    expect(effortStepAtIndex(steps, -5, -1)?.id).toBe("low");
    expect(resolveDefaultEffortIndex(steps)).toBe(1);
  });

  it("reversed agent order (off last) is flipped to ascending", () => {
    const steps = buildEffortSliderSteps({
      options: [
        { id: "high", label: "High" },
        { id: "low", label: "Low" },
        { id: "off", label: "Off" },
      ],
    });
    expect(steps.map((step) => step.id)).toEqual(["off", "low", "high"]);
  });

  it("index falls back to the default level, then medium, then the first enabled step", () => {
    const steps = buildEffortSliderSteps({ options, promptInjectedValues: ["ultrathink"] });
    expect(effortSliderIndex(steps, "high")).toBe(2);
    expect(effortSliderIndex(steps, "missing")).toBe(1);
    expect(effortSliderIndex(steps, null)).toBe(1);
  });
});

describe("plus composer speed tiers", () => {
  it("classifies service-tier options including localized and hyphenated variants", () => {
    expect(classifySpeedTier({ id: "default", label: "Normal" })).toBe("standard");
    expect(classifySpeedTier({ id: "priority", label: "Priority" })).toBe("fast");
    expect(classifySpeedTier({ id: "fast", label: "快速" })).toBe("fast");
    expect(classifySpeedTier({ id: "ultrafast", label: "Ultrafast" })).toBe("ultrafast");
    expect(classifySpeedTier({ id: "ultra-fast", label: "极速" })).toBe("ultrafast");
  });

  it("two-tier models stay two-tier and preserve labels and descriptions", () => {
    const tiers = buildSpeedTiers({
      serviceTierOptions: [
        { id: "default", label: "Normal", isDefault: true },
        { id: "fast", label: "Fast", description: "2x output speed" },
      ],
    });
    expect(tiers).toEqual([
      { id: "standard", value: "default", label: "Normal", selected: true },
      {
        id: "fast",
        value: "fast",
        label: "Fast",
        description: "2x output speed",
        selected: false,
      },
    ]);
  });

  it("three-tier models expose Standard, Fast and Ultrafast", () => {
    const tiers = buildSpeedTiers({
      serviceTierOptions: [
        { id: "default", label: "Standard", isDefault: true },
        { id: "fast", label: "Fast" },
        { id: "ultrafast", label: "Ultrafast" },
      ],
      serviceTierValue: "ultrafast",
    });
    expect(tiers?.map((tier) => [tier.id, tier.selected])).toEqual([
      ["standard", false],
      ["fast", false],
      ["ultrafast", true],
    ]);
  });

  it("boolean fastMode maps to two tiers (Standard/Fast) without a fake Ultrafast", () => {
    const tiers = buildSpeedTiers({ fastModeValue: true });
    expect(tiers).toEqual([
      { id: "standard", value: false, selected: false },
      { id: "fast", value: true, selected: true },
    ]);
    expect(buildSpeedTiers({})).toBeNull();
  });

  it("ultracode hides with its sub-switch unless it is currently on", () => {
    expect(
      shouldShowUltracode({ supported: true, subSwitchEnabled: false, currentlyOn: false }),
    ).toBe(false);
    expect(
      shouldShowUltracode({ supported: true, subSwitchEnabled: false, currentlyOn: true }),
    ).toBe(true);
    expect(
      shouldShowUltracode({ supported: false, subSwitchEnabled: true, currentlyOn: true }),
    ).toBe(false);
  });
});

describe("plus composer context menu", () => {
  it("lists seven categories and marks missing upstream entries disabled", () => {
    const categories = buildPlusContextCategories({
      canPickFolder: false,
      linkedEnvironmentCount: 0,
    });
    expect(categories).toHaveLength(7);
    expect(categories.find((category) => category.id === "preview")).toMatchObject({
      enabled: false,
      disabledReason: "preview-panel",
    });
    expect(categories.find((category) => category.id === "folder")?.enabled).toBe(false);
    expect(categories.find((category) => category.id === "environment")?.enabled).toBe(false);
    const ready = buildPlusContextCategories({ canPickFolder: true, linkedEnvironmentCount: 2 });
    expect(ready.filter((category) => category.enabled)).toHaveLength(6);
  });

  it("search categories insert the upstream trigger text", () => {
    expect(plusContextTriggerText("workspace")).toBe("@");
    expect(plusContextTriggerText("environment")).toBe("@");
    expect(plusContextTriggerText("pull-request")).toBe("#");
    expect(plusContextTriggerText("skill")).toBe("$");
    expect(plusContextTriggerText("files")).toBeNull();
  });
});

describe("plus composer narrow layout", () => {
  it("folds at 900px and again at 640px", () => {
    expect(resolvePlusComposerLayout(1280)).toBe("full");
    expect(resolvePlusComposerLayout(900)).toBe("full");
    expect(resolvePlusComposerLayout(899)).toBe("compact");
    expect(resolvePlusComposerLayout(640)).toBe("compact");
    expect(resolvePlusComposerLayout(639)).toBe("overflow");
  });
});

describe("plus unified picker helpers", () => {
  it("orders providers by saved ids and moves entries cleanly", () => {
    const entries = [{ instanceId: "a" }, { instanceId: "b" }, { instanceId: "c" }];
    expect(applyProviderOrder(entries, ["c", "a"]).map((e) => e.instanceId)).toEqual([
      "c",
      "a",
      "b",
    ]);
    expect(moveProviderOrder(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    expect(moveProviderOrder(["a", "b"], "a", "a")).toEqual(["a", "b"]);
  });

  it("resolves default speed tier from explicit default or standard", () => {
    const tiers = buildSpeedTiers({ fastModeValue: true })!;
    expect(resolveDefaultSpeedTier(tiers)?.id).toBe("standard");
  });
});
