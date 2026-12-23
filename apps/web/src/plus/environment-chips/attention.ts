import { hasUnseenCompletion } from "@t3tools/client-runtime/state/thread-status";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveThreadLastVisitedAt } from "../../components/Sidebar.logic";

export function needsAttention(
  thread: EnvironmentThreadShell,
  visited: string | undefined,
  includeUnread: boolean,
) {
  if (isThreadWorking(thread)) return false;
  return (
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.pendingSubagentRequest != null ||
    (includeUnread &&
      hasUnseenCompletion({
        ...thread,
        lastVisitedAt: resolveThreadLastVisitedAt(thread.lastVisitedAt, visited),
      }))
  );
}
