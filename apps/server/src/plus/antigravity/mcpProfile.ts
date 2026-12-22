// oxlint-disable-next-line effecttsgo/node-builtin-import -- Effect's symlink lacks a type argument for Windows junctions.
import * as NodeFSP from "node:fs/promises";

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";

const helperProfileLocks = new Map<string, Semaphore.Semaphore>();

function lockForHelperProfile(sourceProfile: string): Semaphore.Semaphore {
  const existing = helperProfileLocks.get(sourceProfile);
  if (existing) return existing;
  const created = Semaphore.makeUnsafe(1);
  helperProfileLocks.set(sourceProfile, created);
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
 * Links (Unix/macOS) or copies (Windows) the user's global Antigravity MCP config into
 * `<profileDirectory>/config/mcp_config.json`, replacing 0-byte or empty `{"mcpServers":{}}`
 * placeholders while preserving any non-empty profile-local override.
 */
export const syncAntigravityGlobalMcpConfig = Effect.fn("plus.syncAntigravityGlobalMcpConfig")(
  function* (input: {
    readonly profileDirectory: string;
    readonly userHome: string;
    readonly platform: NodeJS.Platform;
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
      if (existingText !== undefined) {
        yield* fs
          .remove(destination)
          .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.void));
      }

      if (input.platform === "win32") {
        const contents = yield* fs.readFileString(target);
        yield* fs.writeFileString(destination, contents);
      } else {
        yield* Effect.tryPromise({
          try: () => NodeFSP.symlink(target, destination, "file"),
          catch: (cause) => new AntigravityMcpLinkError({ link: destination, cause }),
        });
      }
    }).pipe(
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
    const lock = lockForHelperProfile(sourceProfile);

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
