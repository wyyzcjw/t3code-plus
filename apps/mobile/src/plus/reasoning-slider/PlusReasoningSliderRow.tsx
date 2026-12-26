import {
  isReasoningControl,
  type getPromptControlledTraits,
} from "@t3tools/client-runtime/model-traits";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ProviderOptionDescriptor } from "@t3tools/contracts/model";
import { getProviderOptionCurrentValue } from "@t3tools/shared/model";
import { useGT } from "gt-react-native";
import { View } from "react-native";

import * as Dialog from "../../components/ui/Dialog";
import { AppText as Text } from "../../components/ui/AppText";
import { useAppearancePreferences } from "../../features/settings/appearance/AppearancePreferencesProvider";
import { selectableChoices } from "../../features/threads/thread-settings-options";
import { PlusReasoningPowerSlider } from "./PlusReasoningPowerSlider";

type SelectDescriptor = Extract<ProviderOptionDescriptor, { type: "select" }>;

export function isPlusReasoningSliderDescriptor(
  descriptor: ProviderOptionDescriptor,
): descriptor is SelectDescriptor {
  return (
    descriptor.type === "select" &&
    isReasoningControl(descriptor) &&
    selectableChoices(descriptor).length >= 2
  );
}

function buildSliderChoices(descriptor: SelectDescriptor): ReadonlyArray<{
  readonly id: string;
  readonly label: string;
}> {
  return selectableChoices(descriptor).map((choice) => ({
    id: choice.id,
    label: choice.label,
  }));
}

function findSelectedChoiceIndex(
  choices: ReadonlyArray<{ readonly id: string; readonly label: string }>,
  selectedId: string,
): number {
  for (let index = 0; index < choices.length; index += 1) {
    if (choices[index]?.id === selectedId) {
      return index;
    }
  }
  return 0;
}

export function PlusReasoningSliderRow(props: {
  readonly descriptor: SelectDescriptor;
  readonly session: {
    readonly promptTraits: ReturnType<typeof getPromptControlledTraits>;
    readonly displayedModelSelection: ModelSelection | null;
    readonly reportedModelSelection: ModelSelection | null;
    readonly applyOptionChange: (id: string, value: string | boolean) => void;
  };
}) {
  const gt = useGT();
  const { themeAppearance } = useAppearancePreferences();
  const { descriptor, session } = props;
  const choices = buildSliderChoices(descriptor);
  const isPrimary = descriptor.id === session.promptTraits.primarySelectDescriptor?.id;
  const current = getProviderOptionCurrentValue(
    descriptor,
    session.displayedModelSelection,
    session.reportedModelSelection,
  );
  const selectedId =
    session.promptTraits.ultrathinkPromptControlled && isPrimary
      ? "ultrathink"
      : typeof current === "string"
        ? current
        : (choices[0]?.id ?? "");
  const locked = session.promptTraits.ultrathinkInBodyText && isPrimary;
  const selectedIndex = findSelectedChoiceIndex(choices, selectedId);
  const selectedChoiceLabel = choices[selectedIndex]?.label ?? "";
  const lockedTitle = gt`Reasoning controlled by prompt`;
  const lockedMessage = gt`Your prompt contains "ultrathink" in the text. Remove it to change this option.`;
  const handleSelect = (nextId: string) => {
    if (locked) {
      Dialog.alert(lockedTitle, lockedMessage);
      return;
    }
    session.applyOptionChange(descriptor.id, nextId);
  };

  return (
    <View className="border-b border-border-subtle bg-grouped-card px-4 pb-2.5 pt-2">
      <View className="mb-1 flex-row items-center justify-between gap-2">
        <Text className="text-sm font-t3-medium text-foreground">{descriptor.label}</Text>
        <Text className="text-sm tabular-nums text-foreground-muted" numberOfLines={1}>
          {`${selectedChoiceLabel} · ${selectedIndex + 1} / ${choices.length}`}
        </Text>
      </View>
      {locked ? <Text className="mb-1 text-2xs text-foreground-muted">{lockedMessage}</Text> : null}
      <PlusReasoningPowerSlider
        ariaLabel={descriptor.label}
        choices={choices}
        selectedId={selectedId}
        isDarkMode={themeAppearance === "dark"}
        disabled={locked}
        onSelect={handleSelect}
      />
    </View>
  );
}
