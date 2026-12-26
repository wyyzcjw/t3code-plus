import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { environmentServerConfigsAtom } from "../state/server";
export function useMobileFlag(id: string, environmentId: EnvironmentId | null) {
  return useAtomValue(environmentServerConfigsAtom, (configs) => {
    const config =
      environmentId === null ? configs.values().next().value : configs.get(environmentId);
    return config?.settings.plus?.[id] !== false;
  });
}
