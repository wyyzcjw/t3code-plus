import { useState } from "react";

export function useTaskExpansion(collapsedTasks: Set<string>, id: string, autoExpand: boolean) {
  const [collapsed, setCollapsed] = useState(() => collapsedTasks.has(id));

  function setTaskExpanded(expanded: boolean) {
    if (expanded) collapsedTasks.delete(id);
    else collapsedTasks.add(id);
    setCollapsed(!expanded);
  }

  return autoExpand ? { expanded: !collapsed, setExpanded: setTaskExpanded } : null;
}
