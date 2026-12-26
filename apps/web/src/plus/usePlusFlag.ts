import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { primaryServerSettingsAtom, serverEnvironment } from "../state/server";
import { isPlusEnabled } from "./registry";

export function usePlusFlag(environmentId: EnvironmentId | null | undefined, id: string) {
  return useAtomValue(
    environmentId ? serverEnvironment.settingsValueAtom(environmentId) : primaryServerSettingsAtom,
    (settings) => isPlusEnabled(settings?.plus, id),
  );
}
