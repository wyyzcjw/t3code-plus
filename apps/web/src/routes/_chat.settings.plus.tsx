import { createFileRoute } from "@tanstack/react-router";
import { PlusSettingsPanel } from "../plus/PlusSettingsPanel";

export const Route = createFileRoute("/_chat/settings/plus")({ component: PlusSettingsPanel });
