import * as Schema from "effect/Schema";
import { ThreadId } from "../baseSchemas.ts";

export const PLUS_DRAFT_LIMIT = 65536;
// Assistant quotes are serialized inline, even when the attachment and context lists are empty.
export const isPlainDraftText = (text: string) =>
  !/t3-(?:citation|context|thread):\/\//i.test(text);
export const PlusDraft = Schema.Struct({
  threadId: ThreadId,
  text: Schema.String.check(
    Schema.isMaxLength(PLUS_DRAFT_LIMIT),
    Schema.makeFilter(isPlainDraftText),
  ),
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});
export type PlusDraft = typeof PlusDraft.Type;
export class PlusDraftError extends Schema.TaggedError<PlusDraftError>()("PlusDraftError", {
  message: Schema.String,
}) {}
