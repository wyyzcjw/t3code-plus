import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

// TPlus Code T+ mark (own branding). Export name kept for upstream-sync
// compatibility; renders no T3 Tools trademark.
export function T3Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 725 / 462;
  return (
    <Svg
      // oxlint-disable-next-line t3code/no-untranslated-copy -- product name, not translated
      accessibilityLabel="TPlus Code"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="0 0 725 462"
    >
      <ThemedPath
        d="M0 0H410V95H260V462H155V95H0ZM527 59H610V174H725V259H610V380H527V259H413V174H527Z"
        fill="currentColor"
        color={props.color}
        colorClassName={props.colorClassName}
      />
    </Svg>
  );
}
