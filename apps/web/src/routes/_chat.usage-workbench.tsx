import { createFileRoute } from "@tanstack/react-router";

import { UsageWorkbenchPage } from "../plus/usage-workbench/UsageWorkbenchPage";

export const Route = createFileRoute("/_chat/usage-workbench")({
  component: UsageWorkbenchPage,
});
