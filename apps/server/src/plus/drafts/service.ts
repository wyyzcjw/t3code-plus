import { PlusDraft, PlusDraftError } from "@t3tools/contracts/rpc";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { ServerSettingsService } from "../../serverSettings.ts";
import { ThreadManagementService } from "../../orchestration-v2/ThreadManagementService.ts";
import { subscribeBeforeSnapshot } from "../../utils/subscribeBeforeSnapshot.ts";

import { makeDraftFiles } from "./files.ts";

const unavailable = () => new PlusDraftError({ message: "Draft synchronization unavailable" });
const encode = Schema.encodeEffect(Schema.fromJsonString(PlusDraft));
const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(PlusDraft));

export const makeDraftService = Effect.fn("PlusDraftService.make")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const { directory, fileFor, lock } = yield* makeDraftFiles();
  const settings = yield* ServerSettingsService;
  const threads = yield* ThreadManagementService;
  const events = yield* PubSub.unbounded<PlusDraft>();
  const check = Effect.fn("PlusDraftService.check")(function* (threadId: ThreadId) {
    if ((yield* settings.getSettings).plus["plus.workspace.draftSync"] !== true)
      return yield* unavailable();
    const shell = yield* threads.getThreadShell(threadId);
    if (!shell || shell.deletedAt !== null) return yield* unavailable();
  });
  const read = Effect.fn("PlusDraftService.read")(function* (threadId: ThreadId) {
    const file = fileFor(threadId);
    if (!(yield* fs.exists(file))) return { threadId, revision: 0, text: "" };
    const decoded = yield* fs.readFileString(file).pipe(
      Effect.flatMap(decode),
      Effect.orElseSucceed(() => null),
    );
    if (decoded === null || decoded.threadId !== threadId) {
      return { threadId, revision: 0, text: "" };
    }
    return decoded;
  });
  const save = Effect.fn("PlusDraftService.save")(
    function* (input: PlusDraft) {
      yield* check(input.threadId);
      const current = yield* read(input.threadId);
      if (current.revision !== input.revision || current.text === input.text) return current;
      // Empty snapshots retain their revision so delayed writes cannot resurrect sent text.
      const next = { ...input, revision: current.revision + 1 };
      const file = fileFor(input.threadId);
      yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 });
      yield* Effect.uninterruptible(
        Effect.gen(function* () {
          yield* fs.writeFileString(file + ".tmp", yield* encode(next), { mode: 0o600 });
          yield* fs.rename(file + ".tmp", file);
          yield* PubSub.publish(events, next);
        }),
      );
      return next;
    },
    lock.withPermits(1),
    Effect.mapError(unavailable),
  );
  const subscribe = (threadId: ThreadId) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const { latest, changes } = yield* subscribeBeforeSnapshot(
          events,
          check(threadId).pipe(Effect.andThen(read(threadId))),
          lock,
        );
        return Stream.concat(
          Stream.make(latest),
          changes.pipe(Stream.filter((d) => d.threadId === threadId)),
        );
      }),
    ).pipe(Stream.mapError(unavailable));
  return { save, subscribe };
});
