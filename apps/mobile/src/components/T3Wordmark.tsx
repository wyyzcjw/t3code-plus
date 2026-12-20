import type { ColorValue } from "react-native";
import Svg, { Path, Text as SvgText } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);
const ThemedText = withUniwind(SvgText);

// Code Plus wordmark (own branding). Export name kept for upstream-sync
// compatibility; renders no T3 Tools trademark.
export function T3Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 300 / 64;
  return (
    <Svg
      // oxlint-disable-next-line t3code/no-untranslated-copy -- product name, not translated
      accessibilityLabel="Code Plus"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="0 0 300 64"
    >
      <ThemedPath
        d="M46 14 A22 22 0 1 0 46 50"
        fill="none"
        stroke="currentColor"
        strokeWidth={8}
        strokeLinecap="round"
        color={props.color}
        colorClassName={props.colorClassName}
      />
      <Path d="M52 22v20M42 32h20" stroke="#34d399" strokeWidth={7} strokeLinecap="round" />
      <ThemedText
        x={72}
        y={45}
        fill="currentColor"
        fontSize={34}
        fontWeight="700"
        color={props.color}
        colorClassName={props.colorClassName}
      >
        {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product name, not translated */}
        Code Plus
      </ThemedText>
    </Svg>
  );
}
