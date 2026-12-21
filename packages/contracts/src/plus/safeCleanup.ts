import * as Schema from "effect/Schema";
import { ThreadId } from "../baseSchemas.ts";

export const PlusThreadCleanupInspectionInput = Schema.Struct({
  threadId: ThreadId,
});
export type PlusThreadCleanupInspectionInput = typeof PlusThreadCleanupInspectionInput.Type;

export const PlusThreadCleanupInspection = Schema.Struct({
  threadId: ThreadId,
  worktreePath: Schema.NullOr(Schema.String),
  branch: Schema.NullOr(Schema.String),
  isWorking: Schema.Boolean,
  openTerminalCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  dirtyFileCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  unmergedCommitCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  detachedHead: Schema.Boolean,
  gitOperationInProgress: Schema.Boolean,
  canRemoveWorktree: Schema.Boolean,
  worktreeKeptReason: Schema.NullOr(Schema.String),
});
export type PlusThreadCleanupInspection = typeof PlusThreadCleanupInspection.Type;

export class PlusThreadCleanupError extends Schema.TaggedError<PlusThreadCleanupError>()(
  "PlusThreadCleanupError",
  {
    message: Schema.String,
  },
) {}
