// oxlint-disable-next-line effecttsgo/node-builtin-import -- Effect's symlink lacks a type argument for Windows junctions.
import * as NodeFSP from "node:fs/promises";

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";

const profileLocks = new Map<string, Semaphore.Semaphore>();

function lockForProfile(sourceProfile: string): Semaphore.Semaphore {
  const existing = profileLocks.get(sourceProfile);
  if (existing) return existing;
  const created = Semaphore.makeUnsafe(1);
  profileLocks.set(sourceProfile, created);
  return created;
}

const JsonObject = Schema.Record(Schema.String, Schema.Unknown);
const decodeJsonObject = Schema.decodeUnknownOption(Schema.fromJsonString(JsonObject));
const decodePlainObject = Schema.decodeUnknownOption(JsonObject);

export const EMPTY_MCP_CONFIG_JSON = '{"mcpServers":{}}\n';

export class AntigravityMcpLinkError extends Schema.TaggedError<AntigravityMcpLinkError>()(
  "AntigravityMcpLinkError",
  { link: Schema.String, cause: Schema.Defect() },
) {
  override get message(): string {
    return `Could not link Antigravity MCP configuration at ${this.link}.`;
  }
}

// On POSIX, a private relative hop distinguishes new Plus-owned fallback links from identical
// absolute links created by earlier versions or by the user. The target file is never modified.
const fallbackLinkMarker = ".tplus-mcp-fallback";

const hasFileErrorCode = (cause: unknown, code: string) =>
  typeof cause === "object" && cause !== null && "code" in cause && cause.code === code;

const readLinkIfPresent = async (file: string): Promise<string | undefined> => {
  try {
    return await NodeFSP.readlink(file);
  } catch (cause) {
    if (hasFileErrorCode(cause, "ENOENT") || hasFileErrorCode(cause, "EINVAL")) return undefined;
    throw cause;
  }
};

const unlinkIfPresent = async (file: string) => {
  try {
    await NodeFSP.unlink(file);
  } catch (cause) {
    if (!hasFileErrorCode(cause, "ENOENT")) throw cause;
  }
};

export const readAntigravityMcpReuse = <E>(
  get: Effect.Effect<{ readonly plus: Readonly<Record<string, unknown>> }, E>,
) =>
  get.pipe(
    Effect.map(({ plus }) => plus["plus.agent.antigravityMcpReuse"] !== false),
    Effect.orElseSucceed(() => false),
  );

/** Retire only a verifiable Plus link. Do not allow an ambiguous legacy absolute link to
 * silently reactivate the fallback, or remove it on the user's behalf. */
export const retireAntigravityFallbackMcp = Effect.fn("plus.retireAntigravityFallbackMcp")(
  function* (input: { readonly profileDirectory: string; readonly userHome: string }) {
    const path = yield* Path.Path;
    const dir = path.join(input.profileDirectory, "config");
    const link = path.join(dir, "mcp_config.json");
    const fallback = path.join(input.userHome, ".gemini", "antigravity", "mcp_config.json");
    const marker = path.join(dir, fallbackLinkMarker);
    return yield* Effect.tryPromise({
      try: async () => {
        if (await readLinkIfPresent(dir)) return;
        const target = await readLinkIfPresent(link);
        if (
          target === fallback ||
          (target === fallbackLinkMarker && (await readLinkIfPresent(marker)) !== fallback)
        ) {
          try {
            await NodeFSP.stat(link);
          } catch (cause) {
            // A dangling legacy link cannot currently load a configuration. Preserve it.
            if (hasFileErrorCode(cause, "ENOENT")) return;
            throw cause;
          }
          return "ambiguous" as const;
        }
        if (target === fallbackLinkMarker) {
          await unlinkIfPresent(link);
          await unlinkIfPresent(marker);
        }
      },
      catch: (cause) => new AntigravityMcpLinkError({ link, cause }),
    }).pipe(lockForProfile(input.profileDirectory).withPermit);
  },
);

/**
 * Returns true when an `mcp_config.json` body is empty, whitespace-only, `{}` or `{"mcpServers":{}}`
 * so the Agy CLI placeholder can be replaced safely while keeping non-empty profile-local overrides.
 */
export function isEmptyMcpConfigPlaceholder(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0) return true;
  const parsed = decodeJsonObject(trimmed);
  if (Option.isNone(parsed)) return false;
  const keys = Object.keys(parsed.value);
  if (keys.length === 0) return true;
  if (keys.length === 1 && keys[0] === "mcpServers") {
    const servers = decodePlainObject(parsed.value.mcpServers);
    return Option.isSome(servers) && Object.keys(servers.value).length === 0;
  }
  return false;
}

/**
 * Resolves the user's global Antigravity MCP config, preferring `~/.gemini/config/mcp_config.json`
 * and falling back to `~/.gemini/antigravity/mcp_config.json`.
 */
export const resolveAntigravityGlobalMcpConfigPath = Effect.fn(
  "plus.resolveAntigravityGlobalMcpConfigPath",
)(function* (userHome: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const candidates = [
    path.join(userHome, ".gemini", "config", "mcp_config.json"),
    path.join(userHome, ".gemini", "antigravity", "mcp_config.json"),
  ];
  for (const candidate of candidates) {
    const info = yield* fs.stat(candidate).pipe(Effect.option);
    if (Option.isSome(info) && info.value.type === "File") {
      return candidate;
    }
  }
  return undefined;
});

/**
 * Links the user's global Antigravity MCP config on Unix/macOS. Windows resolves both sources
 * in its single manifest-tracked copy pass. This links the global config into
 * `<profileDirectory>/config/mcp_config.json`, replacing 0-byte or empty `{"mcpServers":{}}`
 * placeholders while preserving any non-empty profile-local override.
 */
export const linkAntigravityGlobalMcpConfig = Effect.fn("plus.linkAntigravityGlobalMcpConfig")(
  function* (input: {
    readonly profileDirectory: string;
    readonly userHome: string;
  }): Effect.fn.Return<void, never, FileSystem.FileSystem | Path.Path> {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const target = yield* resolveAntigravityGlobalMcpConfigPath(input.userHome);
    if (target === undefined) return;

    const profileConfigDir = path.join(input.profileDirectory, "config");
    const destination = path.join(profileConfigDir, "mcp_config.json");

    yield* Effect.gen(function* () {
      const dirIsSymlink = yield* fs.readLink(profileConfigDir).pipe(
        Effect.as(true),
        Effect.orElseSucceed(() => false),
      );
      if (dirIsSymlink) return;

      const existingLink = yield* fs.readLink(destination).pipe(Effect.option);
      if (Option.isSome(existingLink)) {
        // Already symlinked (either upstream ~/.gemini/config/mcp_config.json or user-managed).
        return;
      }

      const existingText = yield* fs.readFileString(destination).pipe(
        Effect.map((value): string | undefined => value),
        Effect.catchReason("PlatformError", "NotFound", () => Effect.undefined),
      );
      if (existingText !== undefined && !isEmptyMcpConfigPlaceholder(existingText)) {
        // Preserve non-empty profile-local override.
        return;
      }

      yield* fs.makeDirectory(profileConfigDir, { recursive: true });
      const fallback = path.join(input.userHome, ".gemini", "antigravity", "mcp_config.json");
      if (target === fallback) {
        const marker = path.join(profileConfigDir, fallbackLinkMarker);
        // Never replace a pre-existing file at the marker path.
        yield* Effect.tryPromise({
          try: () => NodeFSP.symlink(fallback, marker, "file"),
          catch: (cause) => new AntigravityMcpLinkError({ link: marker, cause }),
        });
      }
      if (existingText !== undefined) {
        yield* fs
          .remove(destination)
          .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.void));
      }

      yield* Effect.tryPromise({
        try: () =>
          NodeFSP.symlink(target === fallback ? fallbackLinkMarker : target, destination, "file"),
        catch: (cause) => new AntigravityMcpLinkError({ link: destination, cause }),
      });
    }).pipe(
      lockForProfile(input.profileDirectory).withPermit,
      Effect.catch((error) =>
        Effect.logWarning("Plus Antigravity global MCP reuse skipped.", {
          destination,
          target,
          error,
        }),
      ),
    );
  },
);

/**
 * Checks whether the source profile has any non-empty `config/hooks.json`.
 * Helpers still refuse profiles with global hooks even when MCP servers are isolated.
 */
export const hasAntigravityGlobalHooks = Effect.fn("plus.hasAntigravityGlobalHooks")(function* (
  profileDirectory: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const hooksPath = path.join(profileDirectory, "config", "hooks.json");
  if (!(yield* fs.exists(hooksPath))) return false;
  const info = yield* fs.stat(hooksPath).pipe(Effect.option);
  if (Option.isNone(info) || info.value.type !== "File" || info.value.size > 64_000n) {
    return true;
  }
  const text = yield* fs.readFileString(hooksPath).pipe(Effect.orElseSucceed(() => ""));
  const trimmed = text.trim();
  if (trimmed.length === 0) return false;
  const parsed = decodeJsonObject(trimmed);
  if (Option.isNone(parsed)) return true;
  const hooks = decodePlainObject(parsed.value.hooks ?? parsed.value);
  return Option.isNone(hooks) || Object.keys(hooks.value).length > 0;
});

/**
 * Prepares an isolated helper `GEMINI_HOME` beside `sourceProfileDirectory` that links only
 * `antigravity-acp` credentials/sessions and writes an empty `{"mcpServers":{}}` `mcp_config.json`,
 * so external user MCP servers never block lightweight title or suggestion generation.
 */
export const prepareAntigravityHelperProfile = Effect.fn("plus.prepareAntigravityHelperProfile")(
  function* (input: {
    readonly sourceProfileDirectory: string;
    readonly platform: NodeJS.Platform;
  }) {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const sourceProfile = path.resolve(input.sourceProfileDirectory);
    const lock = lockForProfile(sourceProfile);

    return yield* lock.withPermits(1)(
      Effect.gen(function* () {
        const helperProfile = path.join(
          path.dirname(sourceProfile),
          `${path.basename(sourceProfile)}-helper`,
        );
        const sourceAcpDir = path.join(sourceProfile, "antigravity-acp");
        const helperAcpDir = path.join(helperProfile, "antigravity-acp");
        const helperConfigDir = path.join(helperProfile, "config");

        yield* fs.makeDirectory(helperProfile, { recursive: true, mode: 0o700 });
        yield* fs.makeDirectory(helperConfigDir, { recursive: true, mode: 0o700 });
        yield* fs.makeDirectory(sourceAcpDir, { recursive: true, mode: 0o700 });

        const existingLink = yield* fs.readLink(helperAcpDir).pipe(Effect.option);
        const resolvedExisting = Option.map(existingLink, (target) =>
          path.resolve(path.dirname(helperAcpDir), target),
        );
        if (Option.isNone(resolvedExisting) || resolvedExisting.value !== sourceAcpDir) {
          yield* fs
            .remove(helperAcpDir, { recursive: true, force: true })
            .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.void));
          const linkType = input.platform === "win32" ? "junction" : "dir";
          yield* Effect.tryPromise({
            try: () => NodeFSP.symlink(sourceAcpDir, helperAcpDir, linkType),
            catch: (cause) => new AntigravityMcpLinkError({ link: helperAcpDir, cause }),
          });
        }

        // Write an explicit empty MCP config atomically only when missing or drifted.
        const helperMcpPath = path.join(helperConfigDir, "mcp_config.json");
        const existingMcp = yield* fs.readFileString(helperMcpPath).pipe(
          Effect.map((value): string | undefined => value),
          Effect.catchReason("PlatformError", "NotFound", () => Effect.undefined),
        );
        if (existingMcp !== EMPTY_MCP_CONFIG_JSON) {
          const tmpPath = `${helperMcpPath}.tmp`;
          yield* fs.writeFileString(tmpPath, EMPTY_MCP_CONFIG_JSON, { mode: 0o600 });
          yield* fs.rename(tmpPath, helperMcpPath);
        }
        return helperProfile;
      }),
    );
  },
);
