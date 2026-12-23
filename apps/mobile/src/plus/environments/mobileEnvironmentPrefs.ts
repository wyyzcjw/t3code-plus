import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts";
import { applyCustomOrder, moveOrderKey } from "@t3tools/shared/plus/usageModelPresentation";
import { Atom } from "effect/reactivity";

import { appAtomRegistry } from "../../state/atom-registry";
import { environmentServerConfigsAtom, serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";

export const PLUS_MOBILE_ENV_PREFS_KEY = "plus.mobile.environmentPrefs";

export interface PlusMobileEnvironmentPrefs {
  readonly order?: ReadonlyArray<string>;
  readonly aliases?: Readonly<Record<string, string>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readPlusMobileEnvironmentPrefs(
  plusRecord: Readonly<Record<string, unknown>> | null | undefined,
): PlusMobileEnvironmentPrefs {
  const raw = plusRecord?.[PLUS_MOBILE_ENV_PREFS_KEY];
  if (!isRecord(raw)) return {};
  const order = Array.isArray(raw.order)
    ? raw.order.filter((item): item is string => typeof item === "string" && item.length > 0)
    : undefined;
  const aliases: Record<string, string> = {};
  if (isRecord(raw.aliases)) {
    for (const [key, value] of Object.entries(raw.aliases)) {
      if (typeof value === "string" && value.trim().length > 0) {
        aliases[key] = value.trim().slice(0, 64);
      }
    }
  }
  return {
    ...(order && order.length > 0 ? { order } : {}),
    ...(Object.keys(aliases).length > 0 ? { aliases } : {}),
  };
}

const localOverrideAtom = Atom.make<PlusMobileEnvironmentPrefs | null>(null).pipe(
  Atom.keepAlive,
  Atom.withLabel("plus:mobile:environment-prefs-override"),
);

export function useMobileEnvironmentPrefs() {
  const configs = useAtomValue(environmentServerConfigsAtom);
  const localOverride = useAtomValue(localOverrideAtom);
  const firstEntry = configs.entries().next().value;
  const hostEnvironmentId = firstEntry ? firstEntry[0] : null;
  const plusRecord = firstEntry ? firstEntry[1]?.settings.plus : undefined;
  const serverPrefs = readPlusMobileEnvironmentPrefs(plusRecord);
  const prefs: PlusMobileEnvironmentPrefs = localOverride ?? serverPrefs;
  const updateSettings = useAtomCommand(
    serverEnvironment.updateSettings,
    "plus mobile environment preferences",
  );

  const savePrefs = (next: PlusMobileEnvironmentPrefs) => {
    appAtomRegistry.set(localOverrideAtom, next);
    if (!hostEnvironmentId) return Promise.resolve();
    return updateSettings({
      environmentId: hostEnvironmentId,
      input: {
        patch: {
          plus: {
            ...plusRecord,
            [PLUS_MOBILE_ENV_PREFS_KEY]: next,
          },
        },
      },
    }).finally(() => {
      if (appAtomRegistry.get(localOverrideAtom) === next) {
        appAtomRegistry.set(localOverrideAtom, null);
      }
    });
  };

  const moveEnvironment = (currentIds: ReadonlyArray<string>, targetId: string, delta: -1 | 1) => {
    const nextOrder = moveOrderKey(currentIds, targetId, delta);
    if (!nextOrder) return;
    void savePrefs({ ...prefs, order: nextOrder });
  };

  const setAlias = (environmentId: EnvironmentId, rawAlias: string) => {
    const trimmed = rawAlias.trim().slice(0, 64);
    const nextAliases = { ...prefs.aliases };
    if (trimmed.length === 0) {
      delete nextAliases[environmentId];
    } else {
      nextAliases[environmentId] = trimmed;
    }
    const { aliases: _prev, ...rest } = prefs;
    void savePrefs(Object.keys(nextAliases).length > 0 ? { ...rest, aliases: nextAliases } : rest);
  };

  const reorderEnvironments = (ids: readonly EnvironmentId[], from: number, to: number) => {
    const order = [...ids];
    const id = order[from];
    if (!id || from === to || to < 0 || to >= order.length) return;
    order.splice(from, 1);
    order.splice(to, 0, id);
    void savePrefs({ ...prefs, order });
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
