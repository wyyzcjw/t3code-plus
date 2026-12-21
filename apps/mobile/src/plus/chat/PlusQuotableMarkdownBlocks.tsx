import { msg, useMessages } from "gt-react-native";
import type { ComponentProps } from "react";
import { View } from "react-native";

import { Menu } from "../../components/ui/Menu";
import { ReadAloudMarkdownText } from "../../features/read-aloud/ReadAloudMarkdownText";
import { copyTextWithHaptic } from "../../lib/copyTextWithHaptic";
import { markdownReferenceDefinitions, withReferenceDefinitions } from "../../lib/markdownDocument";
import { SelectableMarkdownText } from "../../native/SelectableMarkdownText";
import { splitQuotableMarkdownBlocks } from "./quotableMarkdownBlocks";

const BLOCK_CITE_MENU_ACTIONS = [
  {
    id: "cite",
    title: msg({ context: "verb, quote selected text" })`Cite`,
    image: "quote.bubble",
  },
  {
    id: "copy-plain",
    title: msg({ context: "verb, copies the block text" })`Copy`,
    image: "doc.on.doc",
  },
  {
    id: "copy-markdown",
    title: msg("Copy as Markdown"),
    image: "doc.text",
  },
] as const;

type SelectableMarkdownProps = ComponentProps<typeof SelectableMarkdownText>;

export function PlusQuotableMarkdownBlocks(
  props: SelectableMarkdownProps & {
    readonly definitions: ReadonlyArray<string>;
    readonly readAloud?:
      | { readonly id: string; readonly markdown: string; readonly readable: boolean }
      | undefined;
  },
) {
  const resolve = useMessages();
  const { definitions, onCiteText, readAloud, ...rest } = props;
  const localDefs =
    definitions.length > 0 ? definitions : markdownReferenceDefinitions(props.markdown);
  const pieces = splitQuotableMarkdownBlocks(props.markdown);

  const renderMarkdownView = (nextProps: SelectableMarkdownProps) =>
    readAloud ? (
      <ReadAloudMarkdownText {...nextProps} readAloud={readAloud} />
    ) : (
      <SelectableMarkdownText {...nextProps} />
    );

  if (!onCiteText || pieces.every((piece) => piece.kind === "prose")) {
    return renderMarkdownView({
      ...rest,
      onCiteText,
      blockQuoteMenuEnabled: Boolean(onCiteText),
    });
  }

  const actions = BLOCK_CITE_MENU_ACTIONS.map((action) => ({
    ...action,
    title: resolve(action.title),
  }));

  return (
    <View style={{ gap: 4 }}>
      {pieces.map((piece) => {
        const pieceMarkdown = withReferenceDefinitions(piece.markdown, localDefs);
        if (piece.kind === "prose") {
          return (
            <View key={`prose:${piece.start}`} style={{ flexShrink: 1, minWidth: 0 }}>
              {renderMarkdownView({
                ...rest,
                markdown: pieceMarkdown,
                onCiteText,
                blockQuoteMenuEnabled: true,
              })}
            </View>
          );
        }
        return (
          <Menu
            key={`block:${piece.blockKind}:${piece.start}`}
            shouldOpenOnLongPress
            actions={actions}
            style={{ flexShrink: 1, minWidth: 0 }}
            onPressAction={({ nativeEvent }) => {
              if (nativeEvent.event === "cite") {
                onCiteText(piece.citeText);
                return;
              }
              copyTextWithHaptic(
                nativeEvent.event === "copy-markdown" ? piece.markdown.trim() : piece.plainText,
              );
            }}
          >
            {renderMarkdownView({
              ...rest,
              markdown: pieceMarkdown,
              enableBlockContextMenu: false,
            })}
          </Menu>
        );
      })}
    </View>
  );
}
