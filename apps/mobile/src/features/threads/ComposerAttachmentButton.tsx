import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { msg, useGT, useMessages } from "gt-react-native";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { Menu } from "../../components/ui/Menu";
import { useAndroidControlSizing } from "../../components/ui/useAndroidControlSizing";
import type { ComposerMediaSource } from "../../lib/composerImages";
import { filterEnabledAttachmentActions } from "../../plus/chat/composerControls";
import { useMobileFlag } from "../../plus/useMobileFlag";
import { mobilePreferencesAtom } from "../../state/preferences";
import { useComposerCamera } from "./ComposerCamera";

export function ComposerAttachmentButton(props: {
  readonly disabled?: boolean;
  readonly size?: "regular" | "large";
  readonly supportsFiles?: boolean;
  readonly children?: ReactNode;
  readonly onPickMedia: (source: ComposerMediaSource) => Promise<void>;
  readonly onPickFiles?: () => Promise<void>;
  /** Present when the environment can keep a key out of chat. */
  readonly onAddSecret?: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { scale } = useAndroidControlSizing();
  const { camera, captureMedia } = useComposerCamera();
  const chatEnhancementsEnabled = useMobileFlag("plus.mobile.chatEnhancements", null);
  const preferencesResult = useAtomValue(mobilePreferencesAtom);
  const preferences = AsyncResult.isSuccess(preferencesResult)
    ? preferencesResult.value
    : undefined;

  const actions: Array<{ id: string; title: string; image: string }> =
    filterEnabledAttachmentActions({
      chatEnhancementsEnabled,
      preferences,
      supportsFiles: Boolean(props.supportsFiles && props.onPickFiles),
    }).map((action) => ({
      id: action.id,
      title: m(action.id === "camera" && !props.supportsFiles ? msg("Take Photo") : action.title),
      image: action.image,
    }));
  if (props.onAddSecret) {
    actions.push({ id: "secret", title: m(msg("Add Secret")), image: "lock" });
  }

  if (actions.length === 0) {
    return props.children ? null : <View className="w-3" />;
  }

  const pick = (id: string) => {
    if (props.disabled) return;
    if (id === "camera") void props.onPickMedia({ captureMedia });
    else if (id === "photos") void props.onPickMedia("library");
    else if (id === "files") void props.onPickFiles?.();
    else if (id === "secret") props.onAddSecret?.();
  };

  const single = chatEnhancementsEnabled && actions.length === 1 ? actions[0] : undefined;
  const label = single?.title ?? (props.children ? gt`Add image` : gt`Add attachment`);
  const onDirectPress = single ? () => pick(single.id) : undefined;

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
      {props.disabled || single ? (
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
