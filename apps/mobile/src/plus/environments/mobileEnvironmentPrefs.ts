import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  createMobileEnvironmentPrefsStore,
  ENVIRONMENT_PREFS_FILE,
  legacyEnvironmentPrefs,
  type MobileEnvironmentPrefs as PlusMobileEnvironmentPrefs,
} from "@t3tools/shared/plus/mobileEnvironmentPrefs";
import { applyCustomOrder, moveOrderKey } from "@t3tools/shared/plus/usageModelPresentation";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import { writeFileAtomically } from "../../lib/atomic-file";
import { environmentServerConfigsAtom } from "../../state/server";
import { useMobileFlag } from "../useMobileFlag";

async function prefsFile() {
  const { File, Paths } = await import("expo-file-system");
  return new File(Paths.document, ENVIRONMENT_PREFS_FILE);
}

const store = createMobileEnvironmentPrefsStore({
  read: async () => {
    const file = await prefsFile();
    return file.exists ? file.text() : null;
  },
  write: async (json) => writeFileAtomically(await prefsFile(), json),
});

export function useMobileEnvironmentPrefs() {
  const enabled = useMobileFlag("plus.mobile.unifiedEnvironments", null);
  const configs = useAtomValue(environmentServerConfigsAtom);
  const local = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const legacy = useMemo(
    () =>
      !enabled || local !== undefined
        ? undefined
        : legacyEnvironmentPrefs(Array.from(configs, ([id, config]) => [id, config.settings.plus])),
    [enabled, local, configs],
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hydrate device storage and import a legacy host record only when enabled.
  useEffect(() => {
    if (enabled) void store.sync(legacy);
  }, [enabled, legacy]);
  const prefs: PlusMobileEnvironmentPrefs = local ?? {};
  const savePrefs = (edit: (current: PlusMobileEnvironmentPrefs) => PlusMobileEnvironmentPrefs) => {
    if (enabled) void store.sync(legacy, edit);
  };

  const moveEnvironment = (currentIds: ReadonlyArray<string>, targetId: string, delta: -1 | 1) => {
    const order = moveOrderKey(currentIds, targetId, delta);
    if (order) savePrefs((current) => ({ ...current, order }));
  };

  const setAlias = (environmentId: EnvironmentId, rawAlias: string) => {
    const trimmed = rawAlias.trim().slice(0, 64);
    savePrefs(({ aliases, ...rest }) => {
      const nextAliases = { ...aliases };
      if (trimmed) nextAliases[environmentId] = trimmed;
      else delete nextAliases[environmentId];
      return Object.keys(nextAliases).length ? { ...rest, aliases: nextAliases } : rest;
    });
  };

  const reorderEnvironments = (ids: readonly EnvironmentId[], from: number, to: number) => {
    const order = [...ids];
    const id = order[from];
    if (!id || from === to || to < 0 || to >= order.length) return;
    order.splice(from, 1);
    order.splice(to, 0, id);
    savePrefs((current) => ({ ...current, order }));
  };
  return { prefs, moveEnvironment, setAlias, reorderEnvironments };
}

export function applyMobileEnvironmentSummaryPrefs<
  T extends {
    readonly environmentId: EnvironmentId;
    readonly environmentLabel: string;
    readonly isPinned?: boolean;
  },
>(items: ReadonlyArray<T>, prefs: PlusMobileEnvironmentPrefs): T[] {
  const withPinnedDefault = [...items].sort((a, b) => {
    const ap = a.isPinned ? 0 : 1;
    const bp = b.isPinned ? 0 : 1;
    return ap - bp;
  });
  const ordered = applyCustomOrder(withPinnedDefault, (item) => item.environmentId, prefs.order);
  if (!prefs.aliases) return ordered;
  return ordered.map((item) => {
    const alias = prefs.aliases?.[item.environmentId];
    return alias ? { ...item, environmentLabel: alias } : item;
  });
}

export function applyMobileFilterEnvironmentPrefs<
  T extends {
    readonly environmentId: EnvironmentId;
    readonly label: string;
  },
>(items: ReadonlyArray<T>, prefs: PlusMobileEnvironmentPrefs): T[] {
  const ordered = applyCustomOrder(items, (item) => item.environmentId, prefs.order);
  if (!prefs.aliases) return ordered;
  return ordered.map((item) => {
    const alias = prefs.aliases?.[item.environmentId];
    return alias ? { ...item, label: alias } : item;
  });
}
