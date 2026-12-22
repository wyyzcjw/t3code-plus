import { describe, expect, it } from "vite-plus/test";
import { resolveComposerAttachmentPresentation } from "./chat/composerControls";
import { resolveReasoningPowerVisuals } from "./reasoning-slider/reasoningSlider.logic";

describe("iOS enhancements T30-T31 logic", () => {
  it("uses native photo sheet when T30 is enabled and native module is available", () => {
    const result = resolveComposerAttachmentPresentation({
      chatEnhancementsEnabled: true,
      quickPhotoSheetEnabled: true,
      supportsNativePhotoSheet: true,
      preferences: undefined,
      supportsFiles: true,
    });
    expect(result.mode).toBe("photo-sheet");
    expect(result.secondaryActions.map((action) => action.id)).toEqual(["camera", "files"]);
  });

  it("falls back to upstream menu when T30 is disabled (Vanilla) or native module absent", () => {
    const vanilla = resolveComposerAttachmentPresentation({
      chatEnhancementsEnabled: false,
      quickPhotoSheetEnabled: false,
      supportsNativePhotoSheet: true,
      preferences: { showCameraAction: false },
      supportsFiles: true,
    });
    expect(vanilla.mode).toBe("menu");
    expect(vanilla.actions.map((action) => action.id)).toEqual(["camera", "photos", "files"]);

    const noNative = resolveComposerAttachmentPresentation({
      chatEnhancementsEnabled: true,
      quickPhotoSheetEnabled: true,
      supportsNativePhotoSheet: false,
      preferences: { showCameraAction: false, showFilesAction: false },
      supportsFiles: true,
    });
    expect(noNative.mode).toBe("single");
    expect(noNative.actions.map((action) => action.id)).toEqual(["photos"]);
  });

  it("resolves neutral, cobalt, and prism tiers across reasoning choices", () => {
    expect(
      resolveReasoningPowerVisuals({ selectedId: "low", selectedIndex: 0, count: 4 }),
    ).toMatchObject({ tier: "neutral", density: "low" });
    expect(
      resolveReasoningPowerVisuals({ selectedId: "high", selectedIndex: 2, count: 4 }),
    ).toMatchObject({ tier: "cobalt", density: "high" });
    expect(
      resolveReasoningPowerVisuals({ selectedId: "ultrathink", selectedIndex: 3, count: 4 }),
    ).toMatchObject({ tier: "prism", density: "max", ratio: 1 });
  });
});
