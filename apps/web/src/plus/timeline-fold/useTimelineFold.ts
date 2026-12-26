// Plus E6 switch read for timeline surfaces. The settings page reads
// `settings.plus` through useScopedSettings, but that hook throws outside
// SettingsScopeProvider, so chat surfaces read the same record from the
// thread's environment settings instead.
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

import { useEnvironmentSettings } from "../../hooks/useSettings";
import { isPlusEnabled } from "../registry";

export const TIMELINE_FOLD_SWITCH_ID = "plus.chat.timelineFold";

export function useTimelineFoldEnabled(environmentId: EnvironmentId): boolean {
  return useEnvironmentSettings(environmentId, (settings) =>
    isPlusEnabled(settings.plus, TIMELINE_FOLD_SWITCH_ID),
  );
}
