import { describe, expect, it } from "vite-plus/test";

import {
  buildEffortSliderSteps,
  buildPlusContextCategories,
  buildSpeedTiers,
  classifySpeedTier,
  effortSliderIndex,
  effortStepAtIndex,
  isHighPermission,
  permissionTone,
  plusContextTriggerText,
  requiresPermissionConfirmation,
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

  it("prompt-injected levels stay visible but disabled", () => {
    const steps = buildEffortSliderSteps({ options, promptInjectedValues: ["ultrathink"] });
    expect(steps.map((step) => step.id)).toEqual(["low", "medium", "high", "ultrathink"]);
    expect(steps.at(-1)?.disabled).toBe(true);
    expect(effortStepAtIndex(steps, 3, 1)?.id).toBe("high");
    expect(effortStepAtIndex(steps, 99, 1)?.id).toBe("high");
    expect(effortStepAtIndex(steps, -5, -1)?.id).toBe("low");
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

  it("index falls back to the default level, then the first enabled step", () => {
    const steps = buildEffortSliderSteps({ options, promptInjectedValues: ["ultrathink"] });
    expect(effortSliderIndex(steps, "high")).toBe(2);
    expect(effortSliderIndex(steps, "missing")).toBe(1);
    expect(effortSliderIndex(steps, null)).toBe(1);
  });
});

describe("plus composer speed tiers", () => {
  it("classifies service-tier options", () => {
    expect(classifySpeedTier({ id: "default", label: "Normal" })).toBe("standard");
    expect(classifySpeedTier({ id: "priority", label: "Priority" })).toBe("fast");
    expect(classifySpeedTier({ id: "ultrafast", label: "Ultrafast" })).toBe("ultrafast");
  });

  it("two-tier models show Ultrafast disabled, default is Standard", () => {
    const tiers = buildSpeedTiers({
      serviceTierOptions: [
        { id: "default", label: "Normal", isDefault: true },
        { id: "fast", label: "Fast" },
      ],
    });
    expect(tiers?.map((tier) => [tier.id, tier.supported, tier.selected])).toEqual([
      ["standard", true, true],
      ["fast", true, false],
      ["ultrafast", false, false],
    ]);
  });

  it("boolean fastMode maps to Standard/Fast with Ultrafast disabled", () => {
    const tiers = buildSpeedTiers({ fastModeValue: true });
    expect(tiers?.map((tier) => [tier.id, tier.supported, tier.selected])).toEqual([
      ["standard", true, false],
      ["fast", true, true],
      ["ultrafast", false, false],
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
