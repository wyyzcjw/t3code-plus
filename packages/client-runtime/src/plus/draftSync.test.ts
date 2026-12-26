import { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { PlusDraft } from "@t3tools/contracts/rpc";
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
  it("backs off without a snapshot, coalesces edits, and retries the newest text", async () => {
    vi.useFakeTimers();
    const f = fixture();
    try {
      f.receive(snapshot(2, "old"));
      f.save.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("offline"));
      f.edit("");
      await vi.advanceTimersByTimeAsync(999);
      f.edit("newest");
      f.receive(snapshot(2, "old"));
      expect(f.save).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(f.save).toHaveBeenLastCalledWith(snapshot(2, "newest"));
      await vi.advanceTimersByTimeAsync(1_999);
      expect(f.save).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1);
      expect(f.save).toHaveBeenCalledTimes(3);
      await vi.runAllTimersAsync();
      expect(f.save).toHaveBeenCalledTimes(3);
    } finally {
      f.stop();
      vi.useRealTimers();
    }
  });
  it("cancels retries when another device wins or the editor unmounts", async () => {
    vi.useFakeTimers();
    const f = fixture();
    try {
      f.receive(snapshot(2, "old"));
      f.save.mockResolvedValue(null);
      f.edit("");
      await vi.advanceTimersByTimeAsync(0);
      f.receive(snapshot(3, "other device"));
      await vi.runAllTimersAsync();
      expect(f.read()).toBe("");
      expect(f.save).toHaveBeenCalledTimes(1);
      f.edit("fresh edit");
      await vi.advanceTimersByTimeAsync(350);
      expect(f.save).toHaveBeenLastCalledWith(snapshot(3, "fresh edit"));
      f.stop();
      await vi.runAllTimersAsync();
      expect(f.save).toHaveBeenCalledTimes(2);
    } finally {
      f.stop();
      vi.useRealTimers();
    }
  });
  it("drains a newer edit on normal close, but not after permission is revoked", async () => {
    for (const flushOnClose of [false, true]) {
      const f = fixture();
      const request = Promise.withResolvers<PlusDraft | null>();
      f.save.mockReturnValueOnce(request.promise);
      f.receive(snapshot(1, "old"));
      f.edit("");
      f.edit("latest");
      f.stop(flushOnClose);
      request.resolve(snapshot(2, ""));
      await request.promise;
      expect(f.save.mock.calls.map(([draft]) => draft)).toEqual(
        flushOnClose ? [snapshot(1, ""), snapshot(2, "latest")] : [snapshot(1, "")],
      );
    }
  });
  it("does not retry a late transport failure after teardown", async () => {
    vi.useFakeTimers();
    const f = fixture();
    try {
      const request = Promise.withResolvers<PlusDraft | null>();
      f.save.mockReturnValueOnce(request.promise);
      f.receive(snapshot(1, "old"));
      f.edit("");
      f.stop();
      request.resolve(null);
      await vi.runAllTimersAsync();
      expect(f.save).toHaveBeenCalledTimes(1);
    } finally {
      f.stop();
      vi.useRealTimers();
    }
  });
});
