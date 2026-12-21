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
  const aspectRatio = 96 / 56;
  return (
    <Svg
      // oxlint-disable-next-line t3code/no-untranslated-copy -- product name, not translated
      accessibilityLabel="TPlus Code"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="0 0 96 56"
    >
      <ThemedPath
        d="M17.5 56V10.5H0V0H48V10.5H30.5V56H17.5ZM66.25 6H77.75V22.25H94V33.75H77.75V50H66.25V33.75H50V22.25H66.25V6Z"
        fill="currentColor"
        color={props.color}
        colorClassName={props.colorClassName}
      />
    </Svg>
  );
}
