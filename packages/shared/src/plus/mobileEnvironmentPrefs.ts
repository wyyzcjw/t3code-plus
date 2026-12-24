import * as Effect from "effect/Effect";

export const LEGACY_ENVIRONMENT_PREFS_KEY = "plus.mobile.environmentPrefs";
export const ENVIRONMENT_PREFS_FILE = "plus-mobile-environment-prefs.json";

export interface MobileEnvironmentPrefs {
  readonly order?: ReadonlyArray<string>;
  readonly aliases?: Readonly<Record<string, string>>;
}

function parsePrefs(raw: unknown): MobileEnvironmentPrefs | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  const order =
    "order" in raw && Array.isArray(raw.order)
      ? raw.order.filter((item): item is string => typeof item === "string" && item.length > 0)
      : [];
  const aliases = Object.fromEntries(
    "aliases" in raw &&
      typeof raw.aliases === "object" &&
      raw.aliases !== null &&
      !Array.isArray(raw.aliases)
      ? Object.entries(raw.aliases).flatMap(([key, value]) =>
          typeof value === "string" && value.trim() ? [[key, value.trim().slice(0, 64)]] : [],
        )
      : [],
  );
  return {
    ...(order.length ? { order } : {}),
    ...(Object.keys(aliases).length ? { aliases } : {}),
  };
}

function decodePrefs(json: string | null | undefined): MobileEnvironmentPrefs | undefined {
  if (json == null) return undefined;
  try {
    return parsePrefs(JSON.parse(json));
  } catch {
    return undefined;
  }
}

export function legacyEnvironmentPrefs(
  sources: ReadonlyArray<readonly [string, Readonly<Record<string, unknown>> | undefined]>,
): MobileEnvironmentPrefs | undefined {
  // If old hosts disagree, use a stable ordering rather than connection/iteration order.
  for (const [, settings] of [...sources].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const prefs = parsePrefs(settings?.[LEGACY_ENVIRONMENT_PREFS_KEY]);
    if (prefs && (prefs.order || prefs.aliases)) return prefs;
  }
  return undefined;
}

export function createMobileEnvironmentPrefsStore(io: {
  readonly read: () => Promise<string | null | undefined>;
  readonly readLegacyCache?: () => Promise<string | null | undefined>;
  readonly write: (json: string) => Promise<void>;
}) {
  let local: MobileEnvironmentPrefs | undefined;
  let loaded = false;
  let writes = Promise.resolve();
  const listeners = new Set<() => void>();
  function publish(prefs: MobileEnvironmentPrefs) {
    local = prefs;
    for (const listener of listeners) listener();
  }
  // Hydration, legacy import, and edits share one queue so a late read cannot undo an edit.
  function sync(
    legacy: MobileEnvironmentPrefs | undefined,
    edit?: (current: MobileEnvironmentPrefs) => MobileEnvironmentPrefs,
  ) {
    if (!edit && loaded && (local !== undefined || !legacy)) return writes;
    writes = writes
      .then(async () => {
        if (!loaded) {
          const raw = await io.read();
          if (raw != null) {
            const prefs = decodePrefs(raw);
            if (prefs) publish(prefs);
          } else if (io.readLegacyCache) {
            const prefs = decodePrefs(await io.readLegacyCache());
            if (prefs) {
              // Do not discard the old cache or publish the migration until durable storage succeeds.
              await io.write(JSON.stringify(prefs));
              publish(prefs);
            }
          }
          loaded = true;
        }
        if (!edit && (local !== undefined || legacy === undefined)) return;
        const next = edit ? edit(local ?? legacy ?? {}) : legacy!;
        await io.write(JSON.stringify(next));
        publish(next);
      })
      .catch((error: unknown) =>
        Effect.runSync(
          Effect.logWarning("Could not persist mobile environment preferences.", error),
        ),
      );
    return writes;
  }
  return {
    sync,
    getSnapshot: () => local,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
