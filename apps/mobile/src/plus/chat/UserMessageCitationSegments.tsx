import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import { parseAssistantImageCitation } from "@t3tools/shared/plus/imageCitations";
import { textDirection } from "@t3tools/shared/textDirection";
import { useGT } from "gt-react-native";
import { memo, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AssistantCitationSheet } from "../../components/AssistantCitationSheet";
import { AppText as Text } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import { useMobileFlag } from "../useMobileFlag";
import type {
  ReviewCommentMessageSegment,
  ReviewInlineComment,
} from "../../features/review/reviewCommentSelection";
import { useAppearancePreferences } from "../../features/settings/appearance/AppearancePreferencesProvider";
import type { NativeMarkdownTextStyle } from "../../native/SelectableMarkdownText.types";
import {
  hasUserMessageCitations,
  splitUserMessageCitationSegments,
} from "./citationSegments.logic";

function flattenQuotePreview(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export const UserMessageCitationCard = memo(function UserMessageCitationCard(props: {
  readonly citation: AssistantCitation;
  readonly textStyle: NativeMarkdownTextStyle;
  readonly onPress: (citation: AssistantCitation) => void;
}) {
  const { citation, textStyle, onPress } = props;
  const gt = useGT();
  const imageCitationsEnabled = useMobileFlag("plus.chat.imageCitations", citation.environmentId);
  const imageCitation = imageCitationsEnabled ? parseAssistantImageCitation(citation) : null;
  const { themeAppearance } = useAppearancePreferences();
  const isDark = themeAppearance === "dark";
  const quotePreview = imageCitation
    ? imageCitation.label
    : flattenQuotePreview(citation.text) || gt`Assistant quote`;
  const comment = citation.comment?.trim() ? citation.comment.trim() : undefined;
  const quoteFontSize = Math.max(12, Math.round(textStyle.fontSize * 0.86));
  const quoteLineHeight = Math.round(quoteFontSize * 1.38);
  const quoteDirection = textDirection(quotePreview);
  const commentDirection = comment ? textDirection(comment) : undefined;

  return (
    <View style={{ width: "100%" }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${gt`Open quote`}: ${quotePreview}`}
        onPress={() => onPress(citation)}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "stretch",
          gap: 8,
          borderRadius: 10,
          borderCurve: "continuous",
          paddingHorizontal: 10,
          paddingVertical: 7,
          backgroundColor: isDark ? "rgba(0, 0, 0, 0.34)" : "rgba(0, 0, 0, 0.08)",
          opacity: pressed ? 0.72 : 1,
        })}
      >
        <View
          style={{
            width: 2.5,
            borderRadius: 2,
            backgroundColor: isDark ? "rgba(255, 255, 255, 0.28)" : "rgba(0, 0, 0, 0.22)",
          }}
        />
        {imageCitation ? (
          <View style={{ justifyContent: "center" }}>
            <SymbolView name="photo" size={14} tintColor={textStyle.mutedColor} />
          </View>
        ) : null}
        <Text
          numberOfLines={2}
          ellipsizeMode="tail"
          style={{
            flex: 1,
            color: textStyle.mutedColor,
            fontFamily: textStyle.fontFamily,
            fontSize: quoteFontSize,
            lineHeight: quoteLineHeight,
            writingDirection: quoteDirection,
          }}
        >
          {quotePreview}
        </Text>
      </Pressable>
      {comment ? (
        <Text
          selectable
          style={{
            marginTop: 5,
            color: textStyle.color,
            fontFamily: textStyle.fontFamily,
            fontSize: textStyle.fontSize,
            lineHeight: textStyle.lineHeight,
            writingDirection: commentDirection,
          }}
        >
          {comment}
        </Text>
      ) : null}
    </View>
  );
});

export function userMessageHasCitations(segments: ReadonlyArray<ReviewCommentMessageSegment>) {
  return segments.some(
    (segment) => segment.kind === "text" && hasUserMessageCitations(segment.text),
  );
}

/** A user message that quotes assistant replies: each quote renders as a tappable two-line card. */
export function UserMessageCitationSegments(props: {
  readonly segments: ReadonlyArray<ReviewCommentMessageSegment>;
  readonly textStyle: NativeMarkdownTextStyle;
  readonly renderReviewComment: (comment: ReviewInlineComment) => ReactNode;
  readonly renderText: (id: string, text: string) => ReactNode;
}) {
  const [selectedCitation, setSelectedCitation] = useState<AssistantCitation | null>(null);
  return (
    <>
      <View style={{ width: "100%", gap: 10 }}>
        {props.segments.flatMap((segment) =>
          segment.kind === "review-comment"
            ? [props.renderReviewComment(segment.comment)]
            : splitUserMessageCitationSegments(segment.text, segment.id).map((part) =>
                part.kind === "citation" ? (
                  <UserMessageCitationCard
                    key={part.id}
                    citation={part.citation}
                    textStyle={props.textStyle}
                    onPress={setSelectedCitation}
                  />
                ) : (
                  props.renderText(part.id, part.text)
                ),
              ),
        )}
      </View>
      {selectedCitation ? (
        <AssistantCitationSheet
          citation={selectedCitation}
          onClose={() => setSelectedCitation(null)}
        />
      ) : null}
    </>
  );
}
