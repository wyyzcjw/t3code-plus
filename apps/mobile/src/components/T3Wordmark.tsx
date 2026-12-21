import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

// Tcode-Plus T+ mark (own branding). Export name kept for upstream-sync
// compatibility; renders no T3 Tools trademark.
export function T3Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 82 / 60;
  return (
    <Svg
      // oxlint-disable-next-line t3code/no-untranslated-copy -- product name, not translated
      accessibilityLabel="Tcode-Plus"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="12 20 82 60"
    >
      <ThemedPath
        d="M18 26h44M40 26v48"
        fill="none"
        stroke="currentColor"
        strokeWidth={11}
        strokeLinecap="round"
        color={props.color}
        colorClassName={props.colorClassName}
      />
      <ThemedPath
        d="M76 50v24M64 62h24"
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.6}
        strokeWidth={10}
        strokeLinecap="round"
        color={props.color}
        colorClassName={props.colorClassName}
      />
    </Svg>
  );
}
