import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import type { ChatAttachment } from "@t3tools/contracts/chatAttachment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { parseAssistantImageCitation } from "@t3tools/shared/plus/imageCitations";
import { useNitroPlusFlag } from "../useNitroPlusFlag.ts";
import { msg } from "gt-i18n";
import { useState, type ComponentType } from "react";
import { Text, View } from "nitro-ui-renderer";
import type { View as NativeView } from "nitro-ui-renderer/hybrids";

import { useMessages } from "../../i18n/messages.ts";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";

type ThumbnailViews = Map<string, NativeView>;

type NitroAttachmentImageProps = {
  readonly threadRef: ScopedThreadRef;
  readonly attachment: ChatAttachment;
  readonly gallery: ReadonlyArray<ChatAttachment>;
  readonly views: ThumbnailViews;
  readonly fitWidth?: number;
  readonly size?: { readonly width: number | undefined; readonly height: number };
  readonly cornerRadius: number;
  readonly background: string;
};

const CARD_RADIUS = 20;
const PEEK_STEP = 10;
const MAX_LAYERS = 3;

export function PlusNitroPhotoDeck(props: {
  readonly messageKey: string;
  readonly threadRef: ScopedThreadRef;
  readonly images: ReadonlyArray<ChatAttachment>;
  readonly views: ThumbnailViews;
  readonly maxWidth: number;
  readonly AttachmentImage: ComponentType<NitroAttachmentImageProps>;
  readonly renderExpandedGrid: () => React.ReactNode;
}) {
  const theme = useTheme();
  const m = useMessages();
  const [state, setState] = useState({
    key: props.messageKey,
    expanded: false,
    activeIndex: 0,
  });
  const count = props.images.length;
  const expanded = state.key === props.messageKey ? state.expanded : false;
  const activeIndex =
    state.key === props.messageKey && state.activeIndex < count ? state.activeIndex : 0;

  if (expanded) {
    return (
      <View layout={{ alignItems: "flex-end", gap: 8 }}>
        <Pressable
          onPress={() => setState({ key: props.messageKey, expanded: false, activeIndex })}
          layout={{
            height: 30,
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            paddingLeft: 10,
            paddingRight: 10,
          }}
          style={{ background: theme.subtle, cornerRadius: 15 }}
        >
          <Icon name="chevron.up" size={11} color={theme.secondary} />
          <Text fontSize={12} fontWeight="medium" color={theme.secondary} iosRenderer="label">
            {m(msg({ context: "verb, collapse expanded photo grid back to stack" })`Collapse`)}
          </Text>
        </Pressable>
        {props.renderExpandedGrid()}
      </View>
    );
  }

  const visibleLayers = Math.min(count, MAX_LAYERS);
  const peekTotal = (visibleLayers - 1) * PEEK_STEP;
  const cardWidth = Math.min(216, Math.max(144, Math.floor(props.maxWidth - peekTotal - 88)));
  const cardHeight = Math.round(cardWidth / 0.78);
  const imageBackground = `${theme.userBubbleForeground}26`;
  const { AttachmentImage } = props;

  const layers: Array<{ readonly layer: number; readonly itemIndex: number }> = [];
  for (let layer = visibleLayers - 1; layer >= 0; layer -= 1) {
    layers.push({ layer, itemIndex: (activeIndex + layer) % count });
  }

  const step = (delta: -1 | 1) => {
    const next = (activeIndex + delta + count) % count;
    setState({ key: props.messageKey, expanded: false, activeIndex: next });
  };

  return (
    <View
      layout={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 10 }}
    >
      <View layout={{ alignItems: "flex-end", gap: 6 }}>
        <Pressable
          onPress={() => setState({ key: props.messageKey, expanded: true, activeIndex })}
          layout={{
            height: 30,
            flexDirection: "row",
            alignItems: "center",
            paddingLeft: 10,
            paddingRight: 10,
          }}
          style={{ background: theme.subtle, cornerRadius: 15 }}
        >
          <Text fontSize={12} fontWeight="medium" color={theme.secondary} iosRenderer="label">
            {m(
              msg({
                context: "verb with photo count, expands a stacked deck of photos into a grid",
              })`Expand ${{ count }}`,
            )}
          </Text>
        </Pressable>
        <View layout={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Pressable
            onPress={() => step(-1)}
            layout={{ width: 26, height: 26, alignItems: "center", justifyContent: "center" }}
            style={{ background: theme.subtle, cornerRadius: 13 }}
          >
            <Icon name="chevron.left" size={11} color={theme.secondary} />
          </Pressable>
          <Pressable
            onPress={() => step(1)}
            layout={{ width: 26, height: 26, alignItems: "center", justifyContent: "center" }}
            style={{ background: theme.subtle, cornerRadius: 13 }}
          >
            <Icon name="chevron.right" size={11} color={theme.secondary} />
          </Pressable>
        </View>
      </View>

      <View layout={{ width: cardWidth + peekTotal, height: cardHeight }}>
        {layers.map(({ layer, itemIndex }) => {
          const attachment = props.images[itemIndex]!;
          const scaleInset = layer * 6;
          const layerHeight = cardHeight - scaleInset * 2;
          return (
            <View
              key={attachment.id}
              isUserInteractionEnabled={layer === 0}
              layout={{
                position: "absolute",
                left: layer * PEEK_STEP,
                top: scaleInset,
                width: cardWidth,
                height: layerHeight,
                overflow: "hidden",
                borderWidth: 1,
              }}
              style={{
                background: theme.card,
                borderColor: theme.border,
                cornerRadius: CARD_RADIUS,
                opacity: 1 - layer * 0.14,
              }}
            >
              <AttachmentImage
                threadRef={props.threadRef}
                attachment={attachment}
                gallery={props.images}
                views={props.views}
                size={{ width: cardWidth, height: layerHeight }}
                cornerRadius={CARD_RADIUS}
                background={imageBackground}
              />
              {layer === 0 ? (
                <View
                  isUserInteractionEnabled={false}
                  layout={{
                    position: "absolute",
                    right: 8,
                    bottom: 8,
                    paddingLeft: 7,
                    paddingRight: 7,
                    paddingTop: 2,
                    paddingBottom: 2,
                  }}
                  style={{ background: "rgba(0, 0, 0, 0.56)", cornerRadius: 10 }}
                >
                  <Text fontSize={11} fontWeight="semibold" color="#ffffff" iosRenderer="label">
                    {`${itemIndex + 1} / ${count}`}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function PlusNitroCitationCard(props: {
  readonly citation: AssistantCitation;
  readonly onPress: () => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const imageCitationsEnabled = useNitroPlusFlag(
    props.citation.environmentId,
    "plus.chat.imageCitations",
  );
  const imageCitation = imageCitationsEnabled ? parseAssistantImageCitation(props.citation) : null;
  const preview = imageCitation
    ? imageCitation.label
    : props.citation.text.replace(/\s+/g, " ").trim() || m(msg("Assistant quote"));
  const comment = props.citation.comment?.trim();

  return (
    <View layout={{ alignSelf: "stretch", gap: 4 }}>
      <Pressable
        onPress={props.onPress}
        layout={{
          flexDirection: "row",
          alignItems: "stretch",
          gap: 8,
          paddingLeft: 10,
          paddingRight: 10,
          paddingTop: 7,
          paddingBottom: 7,
        }}
        style={{
          background: `${theme.userBubbleForeground}16`,
          cornerRadius: 10,
        }}
      >
        <View
          layout={{ width: 3 }}
          style={{
            background: `${theme.userBubbleForeground}48`,
            cornerRadius: 2,
          }}
        />
        {imageCitation ? (
          <View layout={{ justifyContent: "center" }}>
            <Icon name="photo" size={14} color={theme.userBubbleForeground} />
          </View>
        ) : null}
        <Text
          fontSize={13}
          lineHeight={18}
          color={theme.userBubbleForeground}
          numberOfLines={2}
          layout={{ flex: 1 }}
        >
          {preview}
        </Text>
      </Pressable>
      {comment ? (
        <Text fontSize={15} lineHeight={21} color={theme.userBubbleForeground}>
          {comment}
        </Text>
      ) : null}
    </View>
  );
}
