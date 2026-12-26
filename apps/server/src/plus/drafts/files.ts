// oxlint-disable-next-line effecttsgo/node-builtin-import -- Stable, case-insensitive filenames for opaque thread IDs.
import * as NodeCrypto from "node:crypto";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Semaphore from "effect/Semaphore";
import { ServerConfig } from "../../config.ts";

// The RPC save (including its live-thread check) and the durable deletion worker
// must share the same lock. A save which already passed its check finishes before
// purge; a save arriving afterwards sees the deleted thread and cannot recreate it.
const lock = Semaphore.makeUnsafe(1);

export const makeDraftFiles = Effect.fn("PlusDraftFiles.make")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const config = yield* ServerConfig;
  const directory = path.join(config.stateDir, "plus", "drafts");
  const fileFor = (id: ThreadId) =>
    path.join(directory, NodeCrypto.createHash("sha256").update(id).digest("hex") + ".json");
  const purge = (id: ThreadId) =>
    lock.withPermits(1)(
      Effect.forEach(
        [fileFor(id), fileFor(id) + ".tmp"],
        (file) => fs.remove(file, { force: true }),
        {
          discard: true,
        },
      ),
    );
  return { directory, fileFor, lock, purge };
});
