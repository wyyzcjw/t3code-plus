import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

const PLUS_RELEASE_TAG_PATTERN = /^v(\d+)\.(\d+)\.(\d+)-plus\.(\d+)$/;

const BaselinesVersionSchema = Schema.fromJsonString(
  Schema.Struct({
    releaseVersion: Schema.String,
  }),
);
const decodeBaselinesVersion = Schema.decodeUnknownEffect(BaselinesVersionSchema);

export interface ParsedPlusReleaseTag {
  readonly tag: string;
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly plus: number;
}

export class LocalPlusVersionError extends Schema.TaggedError<LocalPlusVersionError>()(
  "LocalPlusVersionError",
  {
    message: Schema.String,
  },
) {}

export function parsePlusReleaseTag(tag: string): ParsedPlusReleaseTag | null {
  const trimmed = tag.trim();
  const match = PLUS_RELEASE_TAG_PATTERN.exec(trimmed);
  if (!match) return null;
  return {
    tag: trimmed,
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    plus: Number(match[4]),
  };
}

export function comparePlusReleaseTags(
  left: ParsedPlusReleaseTag,
  right: ParsedPlusReleaseTag,
): number {
  if (left.major !== right.major) return left.major - right.major;
  if (left.minor !== right.minor) return left.minor - right.minor;
  if (left.patch !== right.patch) return left.patch - right.patch;
  return left.plus - right.plus;
}

export function selectLatestPlusReleaseTag(candidates: ReadonlyArray<string>): string | null {
  let latest: ParsedPlusReleaseTag | null = null;
  for (const candidate of candidates) {
    const parsed = parsePlusReleaseTag(candidate);
    if (!parsed) continue;
    if (latest === null || comparePlusReleaseTags(parsed, latest) > 0) {
      latest = parsed;
    }
  }
  return latest?.tag ?? null;
}

export function formatLocalPlusBuildVersion(baseTag: string, timestampMs: number): string {
  const parsed = parsePlusReleaseTag(baseTag);
  if (!parsed) {
    throw new Error(`Invalid Plus release tag: ${baseTag}`);
  }
  return `${parsed.tag.slice(1)}.local.${timestampMs}`;
}

export const resolveLocalPlusVersion = Effect.fn("plusVersion.resolveLocalPlusVersion")(function* (
  options: { readonly repoRoot?: string } = {},
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const repoRoot = options.repoRoot ?? (yield* path.fromFileUrl(new URL("../..", import.meta.url)));

  const baselinesCandidate = yield* fs
    .readFileString(path.join(repoRoot, "docs/plus/baselines.json"))
    .pipe(
      Effect.flatMap(decodeBaselinesVersion),
      Effect.map((decoded) => decoded.releaseVersion),
      Effect.orElseSucceed(() => null),
    );

  const mergedTagCandidates = yield* spawner
    .string(
      ChildProcess.make("git", ["tag", "--merged", "HEAD", "--list", "v*-plus.*"], {
        cwd: repoRoot,
      }),
    )
    .pipe(
      Effect.map((stdout) =>
        stdout
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.length > 0),
      ),
      Effect.orElseSucceed((): ReadonlyArray<string> => []),
    );

  const describeCandidate = yield* spawner
    .string(
      ChildProcess.make("git", ["describe", "--tags", "--match", "v*-plus.*", "--abbrev=0"], {
        cwd: repoRoot,
      }),
    )
    .pipe(
      Effect.map((stdout) => stdout.trim()),
      Effect.orElseSucceed(() => null),
    );

  const tag = selectLatestPlusReleaseTag([
    ...(baselinesCandidate ? [baselinesCandidate] : []),
    ...mergedTagCandidates,
    ...(describeCandidate ? [describeCandidate] : []),
  ]);

  if (!tag) {
    return yield* new LocalPlusVersionError({
      message:
        "No Plus release version found in docs/plus/baselines.json or reachable v*-plus.* git tags.",
    });
  }

  const timestampMs = yield* Clock.currentTimeMillis;
  return {
    tag,
    version: formatLocalPlusBuildVersion(tag, timestampMs),
  };
});
