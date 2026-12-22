import { msg } from "gt-react-native";

import type { Preferences } from "../../persistence/mobile-preferences";

export const COMPOSER_ATTACHMENT_ACTIONS = [
  {
    id: "camera",
    preference: "showCameraAction",
    title: msg("Take Photo or Video"),
    image: "camera",
  },
  {
    id: "photos",
    preference: "showPhotoLibraryAction",
    title: msg("Photo Library"),
    image: "photo",
  },
  {
    id: "files",
    preference: "showFilesAction",
    title: msg("Choose Files"),
    image: "folder",
  },
] as const;

export type ComposerAttachmentAction = (typeof COMPOSER_ATTACHMENT_ACTIONS)[number];
export type ComposerAttachmentActionId = ComposerAttachmentAction["id"];
export type ComposerAttachmentPreferenceKey = ComposerAttachmentAction["preference"];

export function isVoiceInputButtonVisible(input: {
  readonly chatEnhancementsEnabled: boolean;
  readonly preferences: Pick<Preferences, "showVoiceInputButton"> | undefined;
  readonly phase: string;
}): boolean {
  if (!input.chatEnhancementsEnabled) return true;
  if (input.phase !== "idle" && input.phase !== "error") return true;
  return input.preferences?.showVoiceInputButton === true;
}

export function filterEnabledAttachmentActions(input: {
  readonly chatEnhancementsEnabled: boolean;
  readonly preferences:
    | Pick<Preferences, "showCameraAction" | "showPhotoLibraryAction" | "showFilesAction">
    | undefined;
  readonly supportsFiles: boolean;
}) {
  return COMPOSER_ATTACHMENT_ACTIONS.filter(({ id, preference }) => {
    if (id === "files" && !input.supportsFiles) return false;
    if (!input.chatEnhancementsEnabled) return true;
    return input.preferences?.[preference] !== false;
  });
}

export interface ComposerAttachmentPresentation {
  readonly mode: "none" | "single" | "menu" | "photo-sheet";
  readonly actions: ReadonlyArray<ComposerAttachmentAction>;
  readonly secondaryActions: ReadonlyArray<
    Exclude<ComposerAttachmentAction, { readonly id: "photos" }>
  >;
}

export function resolveComposerAttachmentPresentation(input: {
  readonly chatEnhancementsEnabled: boolean;
  readonly quickPhotoSheetEnabled: boolean;
  readonly supportsNativePhotoSheet: boolean;
  readonly preferences:
    | Pick<Preferences, "showCameraAction" | "showPhotoLibraryAction" | "showFilesAction">
    | undefined;
  readonly supportsFiles: boolean;
}): ComposerAttachmentPresentation {
  const actions = filterEnabledAttachmentActions({
    chatEnhancementsEnabled: input.chatEnhancementsEnabled,
    preferences: input.preferences,
    supportsFiles: input.supportsFiles,
  });
  if (actions.length === 0) {
    return { mode: "none", actions: [], secondaryActions: [] };
  }
  const hasPhotos = actions.some((action) => action.id === "photos");
  if (input.quickPhotoSheetEnabled && input.supportsNativePhotoSheet && hasPhotos) {
    const secondaryActions = actions.filter(
      (action): action is Exclude<ComposerAttachmentAction, { readonly id: "photos" }> =>
        action.id !== "photos",
    );
    return {
      mode: "photo-sheet",
      actions,
      secondaryActions,
    };
  }
  return {
    mode: input.chatEnhancementsEnabled && actions.length === 1 ? "single" : "menu",
    actions,
    secondaryActions: [],
  };
}
