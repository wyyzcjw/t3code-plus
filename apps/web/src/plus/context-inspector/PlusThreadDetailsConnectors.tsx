import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { McpGatewayServer } from "@t3tools/contracts/provider";
import type { McpServerConfig } from "@t3tools/contracts/agentTools";
import { msg, T, useGT, useMessages } from "gt-react";
import { ChevronDownIcon, PlugIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";

import { useMcpSignInDialog } from "../../components/chat/McpSignInDialog";
import { ThreadDetailsControl } from "../../components/chat/ThreadDetailsControl";
import { ThreadDetailsSection } from "../../components/chat/ThreadDetailsSection";
import {
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "../../components/chat/threadDetailsPanelStyles";
import { McpServerIcon } from "../../components/McpServerIcon";
import { Button } from "../../components/ui/button";
import { Switch } from "../../components/ui/switch";
import { stackedThreadToast, toastManager } from "../../components/ui/toast";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { formatEnvironmentQueryError, useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import {
  classifyConnectorHealth,
  summarizeGatewayConnectors,
  type ConnectorHealthState,
} from "./contextInspector.logic";

const HEALTH_DOT_CLASS: Record<ConnectorHealthState, string> = {
  connected: "bg-emerald-500",
  "needs-sign-in": "bg-amber-500",
  unreachable: "bg-error",
  "turned-off": "bg-muted-foreground/40",
};

const HEALTH_LABEL: Record<ConnectorHealthState, string> = {
  connected: msg("Connected"),
  "needs-sign-in": msg("Needs sign-in"),
  unreachable: msg("Unreachable"),
  "turned-off": msg("Turned off"),
};

function ConnectorRow({
  environmentId,
  scopeProjectId,
  server,
  config,
  canEdit,
  canSignIn,
  onRefresh,
}: {
  readonly environmentId: EnvironmentId;
  readonly scopeProjectId: ProjectId | undefined;
  readonly server: McpGatewayServer;
  readonly config: McpServerConfig | undefined;
  readonly canEdit: boolean;
  readonly canSignIn: boolean;
  readonly onRefresh: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const [saving, setSaving] = useState(false);
  const start = useAtomCommand(serverEnvironment.mcpGatewaySignInStart, { reportFailure: false });
  const complete = useAtomCommand(serverEnvironment.mcpGatewaySignInComplete, {
    reportFailure: false,
  });
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });

  const signInInput =
    scopeProjectId === undefined
      ? { server: server.name }
      : { server: server.name, projectId: scopeProjectId };
  const { begin, dialog } = useMcpSignInDialog({
    server: server.name,
    start: async () => {
      const result = await start({ environmentId, input: signInInput });
      return result._tag === "Failure"
        ? { ok: false, message: formatEnvironmentQueryError(result.cause, m) }
        : { ok: true, value: result.value.authorizationUrl };
    },
    complete: async (callbackUrl) => {
      const result = await complete({
        environmentId,
        input: { ...signInInput, callbackUrl },
      });
      if (result._tag === "Success") onRefresh();
      return result._tag === "Failure"
        ? { ok: false, message: formatEnvironmentQueryError(result.cause, m) }
        : { ok: true, value: result.value };
    },
  });

  const health = classifyConnectorHealth(server);
  const statusLabel = m(HEALTH_LABEL[health]);
  const offersSignIn = server.signIn === "signed-out" && server.unavailable === undefined;

  const handleToggle = async (enabled: boolean) => {
    if (!config || saving || !canEdit) return;
    setSaving(true);
    const result = await updateSettings({
      environmentId,
      input: {
        patch: {
          mcpServers: {
            [server.name]: {
              ...config,
              enabled,
            },
          },
        },
      },
    });
    setSaving(false);
    if (result._tag === "Failure") {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: enabled
            ? gt`Could not enable ${{ server: server.name }}`
            : gt`Could not disable ${{ server: server.name }}`,
          description: formatEnvironmentQueryError(result.cause, m),
        }),
      );
      return;
    }
    onRefresh();
  };

  return (
    <div className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]">
      <Tooltip>
        <TooltipTrigger render={<span className="inline-flex shrink-0 items-center" />}>
          <span
            aria-label={statusLabel}
            className={cn("size-2 rounded-full", HEALTH_DOT_CLASS[health])}
          />
        </TooltipTrigger>
        <TooltipPopup side="left" sideOffset={8}>
          {statusLabel}
        </TooltipPopup>
      </Tooltip>

      <McpServerIcon icon={server.icon} className="size-3.5 shrink-0" />

      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-medium text-foreground/85">{server.name}</div>
        <div className="truncate text-2xs text-muted-foreground">
          {server.summary || statusLabel}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {offersSignIn && canSignIn ? (
          <Button type="button" size="micro" variant="outline" onClick={() => void begin()}>
            <T>Sign in</T>
          </Button>
        ) : null}
        {config !== undefined && canEdit ? (
          <Switch
            size="sm"
            checked={config.enabled !== false && health !== "turned-off"}
            disabled={saving}
            aria-label={gt`Toggle ${{ server: server.name }}`}
            onCheckedChange={(checked) => void handleToggle(Boolean(checked))}
          />
        ) : null}
      </div>
      {dialog}
    </div>
  );
}

export function PlusThreadDetailsConnectors({
  environmentId,
  projectId,
}: {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
}) {
  const gt = useGT();
  const m = useMessages();
  const [expanded, setExpanded] = useState(false);

  const settings = useAtomValue(serverEnvironment.settingsValueAtom(environmentId));
  const canEdit = useAtomValue(serverEnvironment.updateSettings.permissionAtom(environmentId));
  const canSignIn = useAtomValue(
    serverEnvironment.mcpGatewaySignInStart.permissionAtom(environmentId),
  );
  const envQuery = useEnvironmentQuery(
    serverEnvironment.mcpGatewayServers({
      environmentId,
      input: {},
    }),
    m,
  );
  const projectQuery = useEnvironmentQuery(
    serverEnvironment.mcpGatewayServers({
      environmentId,
      input: { projectId },
    }),
    m,
  );

  const envServers = envQuery.data?.servers ?? [];
  const projectServers =
    projectQuery.data?.projectId === projectId ? projectQuery.data.servers : [];
  const projectNames = new Set(projectServers.map((entry) => entry.name));
  const entries = [
    ...projectServers.map((server) => ({ server, scopeProjectId: projectId })),
    ...envServers
      .filter((server) => !projectNames.has(server.name))
      .map((server) => ({ server, scopeProjectId: undefined })),
  ];
  if (entries.length === 0) return null;

  const refreshAll = () => {
    envQuery.refresh();
    projectQuery.refresh();
  };

  const summary = summarizeGatewayConnectors(entries.map((entry) => entry.server));
  const badge =
    summary.needsSignIn > 0
      ? gt`${{ count: summary.needsSignIn }} needs sign-in`
      : summary.unreachable > 0
        ? gt`${{ count: summary.unreachable }} unreachable`
        : `${summary.connected}/${summary.total}`;

  return (
    <ThreadDetailsSection
      headingId="thread-details-connectors-heading"
      title={gt`Connectors`}
      showHeading={false}
    >
      <div className="flex flex-col">
        <ThreadDetailsControl
          variant="ghost"
          size="sm"
          part="row"
          aria-expanded={expanded}
          onClick={() => {
            const next = !expanded;
            setExpanded(next);
            if (next) refreshAll();
          }}
        >
          <PlugIcon className={THREAD_DETAILS_PANEL_ICON_CLASS} aria-hidden />
          <span className={cn("min-w-0 flex-1 truncate", THREAD_DETAILS_PANEL_LABEL_CLASS)}>
            <T>Connectors</T>
          </span>
          <span
            className={cn(
              "shrink-0 text-xs tabular-nums",
              summary.attentionCount > 0
                ? "font-medium text-warning-foreground"
                : "text-muted-foreground",
            )}
          >
            {badge}
          </span>
          <ChevronDownIcon
            aria-hidden
            className={cn(
              THREAD_DETAILS_PANEL_CHEVRON_CLASS,
              "transition-transform motion-reduce:transition-none",
              !expanded && "-rotate-90",
            )}
          />
        </ThreadDetailsControl>

        {expanded ? (
          <div className="mt-1 flex max-h-56 flex-col gap-1 overflow-y-auto px-2 pb-1">
            <div className="flex items-center justify-between px-0.5 text-2xs text-muted-foreground">
              <span>
                {gt`${{ connected: summary.connected }} of ${{ total: summary.total }} connected`}
              </span>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={gt`Refresh connectors`}
                onClick={refreshAll}
              >
                <RefreshCwIcon aria-hidden />
              </Button>
            </div>

            {entries.map(({ server, scopeProjectId }) => (
              <ConnectorRow
                key={`${scopeProjectId ?? "env"}:${server.name}`}
                environmentId={environmentId}
                scopeProjectId={scopeProjectId}
                server={server}
                config={
                  scopeProjectId === undefined ? settings?.mcpServers?.[server.name] : undefined
                }
                canEdit={canEdit}
                canSignIn={canSignIn}
                onRefresh={refreshAll}
              />
            ))}
          </div>
        ) : null}
      </div>
    </ThreadDetailsSection>
  );
}
