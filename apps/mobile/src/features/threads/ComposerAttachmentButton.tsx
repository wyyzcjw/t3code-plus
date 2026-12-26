import { useAtomValue } from "@effect/atom-react";
import { PROVIDER_SEND_TURN_MAX_ATTACHMENTS } from "@t3tools/contracts/chatAttachment";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { msg, useGT, useMessages } from "gt-react-native";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { KeyboardController } from "react-native-keyboard-controller";

import { SymbolView } from "../../components/ui/AppSymbol";
import { Menu } from "../../components/ui/Menu";
import { useAndroidControlSizing } from "../../components/ui/useAndroidControlSizing";
import type { ComposerMediaSource } from "../../lib/composerImages";
import {
  resolveComposerAttachmentPresentation,
  type ComposerAttachmentAction,
} from "../../plus/chat/composerControls";
import {
  canPresentNativePhotoSheet,
  presentNativePhotoSheet,
} from "../../plus/photo-sheet/nativePhotoSheet";
import { useMobileFlag } from "../../plus/useMobileFlag";
import { mobilePreferencesAtom } from "../../state/preferences";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { useComposerCamera } from "./ComposerCamera";

const SECRET_MENU_ACTION = { id: "secret", title: msg("Add Secret"), image: "lock" } as const;
export function ComposerAttachmentButton(props: {
  readonly disabled?: boolean;
  readonly size?: "regular" | "large";
  readonly supportsFiles?: boolean;
  readonly existingAttachmentCount?: number;
  readonly children?: ReactNode;
  readonly onPickMedia: (source: ComposerMediaSource) => Promise<void>;
  readonly onPickFiles?: () => Promise<void>;
  /** Present when the environment can keep a key out of chat. */
  readonly onAddSecret?: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { scale } = useAndroidControlSizing();
  const { themeAppearance } = useAppearancePreferences();
  const { camera, captureMedia } = useComposerCamera();
  const chatEnhancementsEnabled = useMobileFlag("plus.mobile.chatEnhancements", null);
  const quickPhotoSheetEnabled = useMobileFlag("plus.mobile.quickPhotoSheet", null);
  const preferencesResult = useAtomValue(mobilePreferencesAtom);
  const preferences = AsyncResult.isSuccess(preferencesResult)
    ? preferencesResult.value
    : undefined;

  const presentation = resolveComposerAttachmentPresentation({
    chatEnhancementsEnabled,
    quickPhotoSheetEnabled,
    supportsNativePhotoSheet: canPresentNativePhotoSheet(),
    preferences,
    supportsFiles: Boolean(props.supportsFiles && props.onPickFiles),
  });

  const secretActions = props.onAddSecret ? [SECRET_MENU_ACTION] : [];
  const mode =
    presentation.mode === "none"
      ? secretActions.length > 0
        ? "single"
        : "none"
      : presentation.mode === "single" && secretActions.length > 0
        ? "menu"
        : presentation.mode;

  if (mode === "none") {
    return props.children ? null : <View className="w-3" />;
  }

  const formatActionTitle = (action: ComposerAttachmentAction | typeof SECRET_MENU_ACTION) =>
    m(action.id === "camera" && !props.supportsFiles ? msg("Take Photo") : action.title);

  const menuActions = [...presentation.actions, ...secretActions];
  const actions = menuActions.map((action) => ({
    id: action.id,
    title: formatActionTitle(action),
    image: action.image,
  }));

  const pick = (id: string) => {
    if (props.disabled || !menuActions.some((action) => action.id === id)) return;
    if (id === "camera") void props.onPickMedia({ captureMedia });
    else if (id === "photos") void props.onPickMedia("library");
    else if (id === "files") void props.onPickFiles?.();
    else if (id === "secret") props.onAddSecret?.();
  };

  const openPhotoSheet = () => {
    if (props.disabled) return;
    void KeyboardController.dismiss();
    const maxSelection = Math.max(
      1,
      PROVIDER_SEND_TURN_MAX_ATTACHMENTS - (props.existingAttachmentCount ?? 0),
    );
    void presentNativePhotoSheet({
      allowVideos: Boolean(props.supportsFiles),
      maxSelection,
      appearance: themeAppearance,
      secondaryActions: [...presentation.secondaryActions, ...secretActions].map((action) => ({
        id: action.id,
        title: formatActionTitle(action),
      })),
      strings: {
        recentsTitle: gt`Recents`,
        closeLabel: gt`Close`,
        addCountTemplate: gt`Add %d`,
        limitedAccessBanner: gt`Limited photo access`,
        manageAccessButton: gt`Manage`,
        permissionTitle: gt`Photo Library Access`,
        permissionMessage: gt`Allow photo access to browse recent photos here, or use the system photo picker.`,
        openSystemPickerButton: gt`Use System Picker`,
        openSettingsButton: gt`Open Settings`,
        emptyTitle: gt`No photos yet`,
      },
    })
      .then((result) => {
        if (result.kind === "assets") {
          void props.onPickMedia({
            preselected: [...result.assets],
            cleanupTemporaryUris: true,
          });
        } else if (result.kind === "action") {
          pick(result.action);
        } else if (result.kind === "system-library") {
          pick("photos");
        }
      })
      .catch(() => {
        pick("photos");
      });
  };

  const single = mode === "single" ? actions[0] : undefined;
  const label = single?.title ?? (props.children ? gt`Add image` : gt`Add attachment`);
  const onDirectPress =
    mode === "photo-sheet" ? openPhotoSheet : single ? () => pick(single.id) : undefined;

  const button =
    props.children !== undefined ? (
      onDirectPress && isValidElement(props.children) ? (
        cloneElement(
          props.children as ReactElement<{ accessibilityLabel?: string; onPress?: () => void }>,
          { accessibilityLabel: label, onPress: onDirectPress },
        )
      ) : (
        props.children
      )
    ) : (
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        onPress={onDirectPress}
        accessibilityState={{ disabled: props.disabled }}
        className="size-[44px] shrink-0 items-center justify-center rounded-full active:opacity-70 disabled:opacity-50"
        disabled={props.disabled}
      >
        <SymbolView
          name="plus"
          size={Math.round((props.size === "large" ? 26 : 20) * scale)}
          weight="regular"
          tintColorClassName="accent-icon"
          type="monochrome"
        />
      </Pressable>
    );

  return (
    <>
      {camera}
      {props.disabled || onDirectPress ? (
        button
      ) : (
        <Menu
          accessible
          accessibilityLabel={label}
          accessibilityRole="button"
          actions={actions}
          onPressAction={({ nativeEvent }) => pick(nativeEvent.event)}
        >
          {button}
        </Menu>
      )}
    </>
  );
}
