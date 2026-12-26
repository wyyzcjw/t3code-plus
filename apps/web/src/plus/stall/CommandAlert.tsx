import { useEffect, useState } from "react";
import { useGT } from "gt-react";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useQuietThreadProjection } from "../../state/entities";
import { Button } from "../../components/ui/button";
import { detectInteractivePrompt } from "./prompts";
import * as DateTime from "effect/DateTime";

export function CommandAlert({
  threadRef,
  runId,
  stop,
  prepare,
}: {
  threadRef: ScopedThreadRef;
  runId: string;
  stop: () => void;
  prepare: (input: string) => boolean;
}) {
  // ChatView reads only the outline, which omits turn items; subscribe here so only the alert re-renders.
  const items = useQuietThreadProjection(threadRef)?.projection.turnItems ?? [];
  const candidates = items.filter(
    (item) =>
      item.runId === runId &&
      item.type === "command_execution" &&
      !item.monitor &&
      !item.completionWake &&
      !item.completedAt &&
      (item.status === "running" || item.status === "waiting"),
  );
  const command =
    candidates.find(
      (item) =>
        item.type === "command_execution" &&
        detectInteractivePrompt(item.output?.slice(-4096) ?? ""),
    ) ?? candidates[0];
  if (!command || command.type !== "command_execution") return null;
  const prompt = detectInteractivePrompt(command.output?.slice(-4096) ?? "");
  return (
    <Warning
      key={JSON.stringify([runId, command.id, DateTime.toEpochMillis(command.updatedAt)])}
      interactive={!!prompt}
      input={command.input}
      stop={stop}
      prepare={prepare}
    />
  );
}
function Warning({
  interactive,
  input,
  stop,
  prepare,
}: {
  interactive: boolean;
  input: string;
  stop: () => void;
  prepare: (input: string) => boolean;
}) {
  const gt = useGT();
  const [state, setState] = useState<"watch" | "alert" | "dismissed">("watch");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A new command update remounts the timer. No polling or automatic interruption.
  useEffect(() => {
    if (state !== "watch") return;
    const timer = window.setTimeout(() => setState("alert"), interactive ? 15000 : 180000);
    return () => window.clearTimeout(timer);
  }, [interactive, state]);
  if (state !== "alert") return null;
  return (
    <div
      role="status"
      className="mx-auto mb-2 flex w-full flex-wrap items-center gap-2 rounded-xl border border-warning/30 bg-card px-3 py-2 text-xs"
    >
      <span className="min-w-40 flex-1">
        {interactive
          ? gt`This command may be waiting for input.`
          : gt`No command output for three minutes. The task may still be running.`}
      </span>
      <Button
        size="xs"
        variant="ghost"
        onClick={() => setState("watch")}
      >{gt`Keep waiting`}</Button>
      <Button
        size="xs"
        variant="outline"
        onClick={() => {
          if (prepare(input)) {
            setState("dismissed");
            stop();
          }
        }}
      >{gt`Stop and prepare retry`}</Button>
      <Button size="xs" variant="ghost" onClick={stop}>{gt`Stop turn`}</Button>
    </div>
  );
}
