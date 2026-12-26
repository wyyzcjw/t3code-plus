import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";

import { environmentPresentations } from "../state/environments.ts";
import { serverEnvironment } from "../state/server.ts";

const NO_CONFIG_ATOM = Atom.make(null);

export function useNitroPlusFlag(
  environmentId: EnvironmentId | null | undefined,
  flagId: string,
  defaultValue = true,
): boolean {
  return useAtomValue(
    environmentId ? serverEnvironment.configValueAtom(environmentId) : NO_CONFIG_ATOM,
    (config) => {
      const val = config?.settings.plus?.[flagId];
      return typeof val === "boolean" ? val : defaultValue;
    },
  );
}

export function useAnyNitroPlusFlag(flagId: string, defaultValue = true): boolean {
  return useAtomValue(environmentPresentations.presentationsAtom, (presentations) => {
    for (const [, presentation] of presentations) {
      const val = presentation.serverConfig?.settings.plus?.[flagId];
      if (typeof val === "boolean") return val;
    }
    return defaultValue;
  });
}
