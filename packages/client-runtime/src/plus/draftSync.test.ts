import { ThreadId, type PlusDraft } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { bindTextDraft } from "./draftSync.ts";

const threadId = ThreadId.make("a");
const snapshot = (revision: number, text: string) => ({ threadId, revision, text });
function fixture(initial: string | null = "", known?: PlusDraft) {
  let text = initial;
  let change = () => {};
  let receive = (_draft: PlusDraft) => {};
  const save = vi.fn(async (draft: PlusDraft): Promise<PlusDraft | null> =>
    snapshot(draft.revision + 1, draft.text),
  );
  const stop = bindTextDraft(
    threadId,
    {
      read: () => text,
      apply: (value) => {
        text = value;
      },
      subscribe: (cb) => {
        change = cb;
        return () => {};
      },
    },
    (cb) => {
      receive = cb;
      return () => {};
    },
    save,
    known,
  );
  return {
    save,
    stop,
    read: () => text,
    receive,
    edit: (value: string | null) => {
      text = value;
      change();
    },
  };
}
describe("text draft synchronization", () => {
  it("does not echo snapshots, send mixed drafts or resurrect cleared text", () => {
    const f = fixture("sent", snapshot(4, "sent"));
    f.receive(snapshot(5, ""));
    f.receive(snapshot(4, "sent"));
    expect(f.read()).toBe("");
    f.edit("[Assistant quote](t3-citation://v1/private)");
    f.receive(snapshot(6, "another edit"));
    expect(f.read()).toContain("private");
    f.edit(null);
    f.receive(snapshot(7, "updated"));
    expect(f.read()).toBeNull();
    f.stop();
    expect(f.save).not.toHaveBeenCalled();
  });
  it("keeps a competing edit local until an explicit edit against the newest revision", () => {
    const f = fixture();
    f.receive(snapshot(1, "first"));
    f.edit("mine");
    f.receive(snapshot(2, "theirs"));
    f.receive(snapshot(3, "theirs again"));
    expect(f.read()).toBe("mine");
    expect(f.save).not.toHaveBeenCalled();
    f.edit("");
    expect(f.save).toHaveBeenCalledWith(snapshot(3, ""));
    f.stop();
  });
  it("retries a disconnected edit when the original revision is still current", async () => {
    const f = fixture();
    f.receive(snapshot(2, "old"));
    f.save.mockResolvedValueOnce(null);
    f.edit("");
    await Promise.resolve();
    f.receive(snapshot(2, "old"));
    expect(f.save).toHaveBeenCalledTimes(2);
    f.stop();
  });
});
