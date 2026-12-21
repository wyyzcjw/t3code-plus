import { hasUnseenCompletion } from "@t3tools/client-runtime/state/thread-status";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveThreadLastVisitedAt } from "../../components/Sidebar.logic";
export function needsAttention(
  thread: EnvironmentThreadShell,
  visited: string | undefined,
  draft: boolean,
) {
  if (isThreadWorking(thread)) return false;
  return (
    draft ||
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.pendingSubagentRequest != null ||
    hasUnseenCompletion({
      ...thread,
      lastVisitedAt: resolveThreadLastVisitedAt(thread.lastVisitedAt, visited),
    })
  );
}
