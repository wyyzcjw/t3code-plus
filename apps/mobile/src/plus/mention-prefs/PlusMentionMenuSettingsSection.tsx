import {
  DEFAULT_PLUS_MOBILE_MENTION_MENU,
  type PlusMentionCategoryMode,
  type PlusMentionMenuSettings,
  type PlusMentionModelMode,
} from "@t3tools/shared/plus/mentionMenuPrefs";
import { useGT } from "gt-react-native";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { SettingsSection } from "../../features/settings/components/SettingsSection";

export function PlusMentionMenuSettingsSection(props: {
  readonly value: PlusMentionMenuSettings | undefined;
  readonly onChange: (next: PlusMentionMenuSettings) => void;
}) {
  const gt = useGT();
  const mentionMenu = props.value ?? DEFAULT_PLUS_MOBILE_MENTION_MENU;
  const update = (patch: Partial<PlusMentionMenuSettings>) =>
    props.onChange({ ...mentionMenu, ...patch });

  const categoryOptions: ReadonlyArray<{
    readonly value: PlusMentionCategoryMode;
    readonly label: string;
  }> = [
    { value: "always", label: gt`Always` },
    { value: "search-only", label: gt`Search` },
    { value: "off", label: gt`Off` },
  ];

  const modelOptions: ReadonlyArray<{
    readonly value: PlusMentionModelMode;
    readonly label: string;
  }> = [
    { value: "all", label: gt`All` },
    { value: "favorites", label: gt`Favorites` },
    { value: "search-only", label: gt`Search` },
    { value: "off", label: gt`Off` },
  ];

  return (
    <SettingsSection title={gt`@ mention menu`}>
      <View className="gap-2 px-4 py-3">
        <View className="gap-0.5">
          <Text className="text-base font-t3-medium text-foreground">{gt`Threads`}</Text>
          <Text className="text-xs text-foreground-muted">
            {gt`Always lists recent active threads when you type @.`}
          </Text>
        </View>
        <SegmentedControl
          size="compact"
          options={categoryOptions}
          selected={mentionMenu.threads}
          onSelect={(threads) => update({ threads })}
        />
      </View>
      <View className="gap-2 border-t border-border px-4 py-3">
        <View className="gap-0.5">
          <Text className="text-base font-t3-medium text-foreground">{gt`Machines`}</Text>
          <Text className="text-xs text-foreground-muted">
            {gt`Show paired and linked machines when mentioning with @.`}
          </Text>
        </View>
        <SegmentedControl
          size="compact"
          options={categoryOptions}
          selected={mentionMenu.machines}
          onSelect={(machines) => update({ machines })}
        />
      </View>
      <View className="gap-2 border-t border-border px-4 py-3">
        <View className="gap-0.5">
          <Text className="text-base font-t3-medium text-foreground">{gt`Models`}</Text>
          <Text className="text-xs text-foreground-muted">
            {gt`Typing a query always searches all available models with favorites first, unless set to Off.`}
          </Text>
        </View>
        <SegmentedControl
          size="compact"
          options={modelOptions}
          selected={mentionMenu.models}
          onSelect={(models) => update({ models })}
        />
      </View>
      <View className="gap-2 border-t border-border px-4 py-3">
        <View className="gap-0.5">
          <Text className="text-base font-t3-medium text-foreground">{gt`Workspace files`}</Text>
          <Text className="text-xs text-foreground-muted">
            {gt`Off hides files completely and skips workspace file scans.`}
          </Text>
        </View>
        <SegmentedControl
          size="compact"
          options={categoryOptions}
          selected={mentionMenu.files}
          onSelect={(files) => update({ files })}
        />
      </View>
    </SettingsSection>
  );
}
