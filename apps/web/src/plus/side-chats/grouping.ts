import type { ThreadRelationshipWalkRow } from "@t3tools/client-runtime/state/thread-relationships";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import * as DateTime from "effect/DateTime";

import { resolveThreadLastVisitedAt } from "../../components/Sidebar.logic";

/**
 * Historical failed subagents fade from red alerts to calm muted history once
 * they are superseded or aged out, while staying visible in "Previous agents".
 */
const STALE_PREVIOUS_AGENT_FAILURE_MS = 24 * 60 * 60 * 1000;

type SubagentTimestamp = DateTime.Utc | string | null | undefined;

function toTimestampMs(value: SubagentTimestamp): number | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return DateTime.toEpochMillis(value);
}

function isPreviousAgentFailureStale(input: {
  readonly status: string | null | undefined;
  readonly failedAt: SubagentTimestamp;
  readonly childThread?:
    | Pick<OrchestrationV2ThreadShell, "archivedAt" | "deletedAt">
    | null
    | undefined;
  readonly parentThread?:
    | Pick<OrchestrationV2ThreadShell, "settledOverride" | "latestUserAuthoredMessageAt">
    | null
    | undefined;
  readonly nowMs?: number;
}): boolean {
  if (input.status !== "failed" && input.status !== "error") return false;
  if (input.childThread?.archivedAt != null || input.childThread?.deletedAt != null) return true;
  if (input.parentThread?.settledOverride === "settled") return true;
  const failedAtMs = toTimestampMs(input.failedAt);
  if (failedAtMs === null) return false;
  const userMessageMs = toTimestampMs(input.parentThread?.latestUserAuthoredMessageAt);
  if (userMessageMs !== null && userMessageMs > failedAtMs) {
    return true;
  }
  const nowMs = input.nowMs ?? Date.now();
  return nowMs - failedAtMs >= STALE_PREVIOUS_AGENT_FAILURE_MS;
}

function resolveSubagentFailureAt(input: {
  readonly agent?:
    | {
        readonly completedAt?: SubagentTimestamp;
        readonly updatedAt?: SubagentTimestamp;
        readonly startedAt?: SubagentTimestamp;
      }
    | null
    | undefined;
  readonly childThread?:
    | Pick<OrchestrationV2ThreadShell, "latestRunCompletedAt" | "updatedAt">
    | null
    | undefined;
}): SubagentTimestamp {
  return (
    input.agent?.completedAt ??
    input.childThread?.latestRunCompletedAt ??
    input.agent?.updatedAt ??
    input.childThread?.updatedAt ??
    input.agent?.startedAt ??
    null
  );
}

type FailurePolicyLineageRow =
  | Pick<ThreadRelationshipWalkRow, "threadId" | "edge">
  | {
      readonly remote: {
        readonly status: string;
        readonly completedAt?: SubagentTimestamp;
        readonly updatedAt?: SubagentTimestamp;
        readonly startedAt?: SubagentTimestamp;
      };
    };

export function createPreviousFailurePolicy(input: {
  readonly parentThread:
    | Pick<OrchestrationV2ThreadShell, "settledOverride" | "latestUserAuthoredMessageAt">
    | null
    | undefined;
  readonly getChildThread: (
    threadId: ThreadId,
  ) =>
    | Pick<
        OrchestrationV2ThreadShell,
        "archivedAt" | "deletedAt" | "latestRunCompletedAt" | "updatedAt"
      >
    | null
    | undefined;
  readonly getSubagent: (threadId: ThreadId) =>
    | {
        readonly completedAt?: SubagentTimestamp;
        readonly updatedAt?: SubagentTimestamp;
        readonly startedAt?: SubagentTimestamp;
      }
    | null
    | undefined;
}) {
  const isRowStale = (row: FailurePolicyLineageRow): boolean => {
    if ("remote" in row) {
      return isPreviousAgentFailureStale({
        status: row.remote.status,
        failedAt: resolveSubagentFailureAt({ agent: row.remote }),
        parentThread: input.parentThread,
      });
    }
    const childThread = input.getChildThread(row.threadId);
    return isPreviousAgentFailureStale({
      status: row.edge.status,
      failedAt: resolveSubagentFailureAt({ agent: input.getSubagent(row.threadId), childThread }),
      childThread,
      parentThread: input.parentThread,
    });
  };
  return {
    isRowStale,
    countActiveFailures: (rows: ReadonlyArray<FailurePolicyLineageRow>): number =>
      rows.filter((row) => {
        const status = "remote" in row ? row.remote.status : row.edge.status;
        return (status === "failed" || status === "error") && !isRowStale(row);
      }).length,
  };
}

const isActiveSideChatStatus = (status: string | null | undefined) =>
  ["pending", "preparing", "queued", "starting", "running", "waiting"].includes(status ?? "");

export function isSideChatAttentionNeeded(
  row: ThreadRelationshipWalkRow,
  shell: OrchestrationV2ThreadShell | null | undefined,
  localLastVisitedAt: string | undefined,
): boolean {
  if (isActiveSideChatStatus(row.edge.status)) return true;
  if (shell?.pendingRuntimeRequest != null) return true;
  const completedAt = shell?.latestRunCompletedAt
    ? DateTime.formatIso(shell.latestRunCompletedAt)
    : null;
  if (completedAt === null) return false;
  const completedAtMs = Date.parse(completedAt);
  if (Number.isNaN(completedAtMs)) return false;
  const lastVisitedAt = resolveThreadLastVisitedAt(
    shell?.lastVisitedAt ? DateTime.formatIso(shell.lastVisitedAt) : null,
    localLastVisitedAt,
  );
  if (row.edge.status === "failed" || row.edge.status === "error") {
    if (!lastVisitedAt) return true;
    const lastVisitedAtMs = Date.parse(lastVisitedAt);
    return Number.isNaN(lastVisitedAtMs) || completedAtMs > lastVisitedAtMs;
  }
  if (row.edge.status === "cancelled" || row.edge.status === "interrupted") return false;
  if (!lastVisitedAt) return true;
  const lastVisitedAtMs = Date.parse(lastVisitedAt);
  return Number.isNaN(lastVisitedAtMs) || completedAtMs > lastVisitedAtMs;
}

export function partitionSideChats(
  sideChats: ReadonlyArray<ThreadRelationshipWalkRow>,
  getShell: (threadId: ThreadId) => OrchestrationV2ThreadShell | null | undefined,
  getLocalLastVisitedAt: (threadId: ThreadId) => string | undefined,
): {
  readonly activeSideChats: ReadonlyArray<ThreadRelationshipWalkRow>;
  readonly previousSideChats: ReadonlyArray<ThreadRelationshipWalkRow>;
} {
  const activeSideChats: ThreadRelationshipWalkRow[] = [];
  const previousSideChats: ThreadRelationshipWalkRow[] = [];
  for (const row of sideChats) {
    if (
      isSideChatAttentionNeeded(row, getShell(row.threadId), getLocalLastVisitedAt(row.threadId))
    ) {
      activeSideChats.push(row);
    } else {
      previousSideChats.push(row);
    }
  }
  return { activeSideChats, previousSideChats };
}
