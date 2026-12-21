import type { EnvironmentProject, EnvironmentThreadShell } from "../state/models.ts";
import type { HomeProjectScope } from "../state/homeProjectScopes.ts";
import { resolveThreadActivityTimestamp } from "../state/threadSort.ts";
import { isThreadWorking } from "../state/threadInbox.ts";
import { adjacentGroupMembers } from "../state/threadGroups.ts";
import type { EnvironmentId } from "@t3tools/contracts";

export type Organization = "default" | "project" | "machine" | "activity" | "created" | "status";
export function machineScopes(
  scopes: readonly HomeProjectScope[],
  environments: readonly { environmentId: EnvironmentId; label: string }[],
): HomeProjectScope[] {
  const machines = new Map<EnvironmentId, EnvironmentProject[]>();
  for (const scope of scopes)
    for (const project of scope.projects) {
      const list = machines.get(project.environmentId) ?? [];
      list.push(project);
      machines.set(project.environmentId, list);
    }
  return [...machines].flatMap(([id, projects]) => {
    const representative = projects[0];
    if (!representative) return [];
    return [
      {
        key: "plus:machine:" + id,
        title: environments.find((e) => e.environmentId === id)?.label ?? id,
        projects,
        representative,
        projectRefs: projects.map((p) => ({ environmentId: id, projectId: p.id })),
        pinned: false,
        archived: false,
      },
    ];
  });
}
const rank = (t: EnvironmentThreadShell) =>
  t.hasPendingApprovals || t.hasPendingUserInput || t.pendingSubagentRequest != null
    ? 0
    : isThreadWorking(t)
      ? 1
      : 2;
export function organizeActive(threads: readonly EnvironmentThreadShell[], mode: Organization) {
  const time = (t: EnvironmentThreadShell) =>
    Date.parse(
      mode === "created" ? t.createdAt : (resolveThreadActivityTimestamp(t) ?? t.createdAt),
    );
  const ordered = [...threads].sort(
    (a, b) => (mode === "status" ? rank(a) - rank(b) : 0) || time(b) - time(a),
  );
  return adjacentGroupMembers(ordered, true);
}
