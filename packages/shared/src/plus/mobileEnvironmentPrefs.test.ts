import { describe, expect, it } from "vite-plus/test";
import {
  createMobileEnvironmentPrefsStore,
  LEGACY_ENVIRONMENT_PREFS_KEY,
  legacyEnvironmentPrefs,
} from "./mobileEnvironmentPrefs.ts";

describe("device-local environment preferences", () => {
  it("preserves edits made with every host disabled across restart and host changes", async () => {
    let disk: string | null = null;
    const storage = {
      read: async () => disk,
      write: async (json: string) => {
        disk = json;
      },
    };
    const first = createMobileEnvironmentPrefsStore(storage);
    await Promise.all([
      first.sync(undefined, () => ({ aliases: { home: "Home" } })),
      first.sync(undefined, (prefs) => ({ ...prefs, order: ["work", "home"] })),
    ]);
    const reopened = createMobileEnvironmentPrefsStore(storage);
    await reopened.sync({ order: ["stale host"] });
    expect(reopened.getSnapshot()).toEqual({ aliases: { home: "Home" }, order: ["work", "home"] });
    await reopened.sync(undefined, () => ({}));
    const cleared = createMobileEnvironmentPrefsStore(storage);
    await cleared.sync({ aliases: { home: "stale alias" } });
    expect(cleared.getSnapshot()).toEqual({});
  });
  it("keeps migrated local preferences after cache eviction and never resurrects stale cache", async () => {
    let disk: string | undefined;
    let cache: string | undefined = '{"order":["work","home"]}';
    const io = {
      read: async () => disk,
      readLegacyCache: async () => cache,
      write: async (json: string) => {
        disk = json;
      },
    };
    const migrated = createMobileEnvironmentPrefsStore(io);
    await migrated.sync({ order: ["other host"] });
    expect(migrated.getSnapshot()).toEqual({ order: ["work", "home"] });
    cache = undefined;
    const reopened = createMobileEnvironmentPrefsStore(io);
    await reopened.sync(undefined);
    expect(reopened.getSnapshot()).toEqual({ order: ["work", "home"] });

    await reopened.sync(undefined, () => ({}));
    cache = '{"order":["stale cache"]}';
    const cleared = createMobileEnvironmentPrefsStore(io);
    await cleared.sync({ order: ["stale host"] });
    expect(cleared.getSnapshot()).toEqual({});
  });
  it("retries a cache migration after a failed durable write without losing the cached record", async () => {
    let disk: string | undefined;
    let fail = true;
    const store = createMobileEnvironmentPrefsStore({
      read: async () => disk,
      readLegacyCache: async () => '{"aliases":{"home":"Home"}}',
      write: async (json) => {
        if (fail) throw new Error("storage unavailable");
        disk = json;
      },
    });
    await store.sync({ order: ["other host"] });
    expect(store.getSnapshot()).toBeUndefined();
    expect(disk).toBeUndefined();
    fail = false;
    await store.sync({ order: ["other host"] });
    expect(store.getSnapshot()).toEqual({ aliases: { home: "Home" } });
    expect(JSON.parse(disk!)).toEqual({ aliases: { home: "Home" } });
  });
  it("imports once, choosing the same legacy record regardless of host order", async () => {
    const a = ["a", { [LEGACY_ENVIRONMENT_PREFS_KEY]: { aliases: { a: "  A  " } } }] as const;
    const b = ["b", { [LEGACY_ENVIRONMENT_PREFS_KEY]: { order: ["b"] } }] as const;
    const legacy = legacyEnvironmentPrefs([b, a]);
    expect(legacy).toEqual(legacyEnvironmentPrefs([a, b]));
    const writes: string[] = [];
    const store = createMobileEnvironmentPrefsStore({
      read: async () => null,
      write: async (json) => {
        writes.push(json);
      },
    });
    await store.sync(legacyEnvironmentPrefs([]));
    expect(writes).toEqual([]);
    await store.sync(legacy);
    await store.sync(legacyEnvironmentPrefs([b]));
    expect(writes.map((json) => JSON.parse(json))).toEqual([{ aliases: { a: "A" } }]);
  });
});
