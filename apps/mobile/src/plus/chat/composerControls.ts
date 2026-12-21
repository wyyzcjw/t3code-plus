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

export type ComposerAttachmentPreferenceKey =
  (typeof COMPOSER_ATTACHMENT_ACTIONS)[number]["preference"];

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
