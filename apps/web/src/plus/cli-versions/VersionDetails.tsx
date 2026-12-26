import { useGT } from "gt-react";
import { useState } from "react";
import { AuthProvidersManageScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ServerProvider } from "@t3tools/contracts/server";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { useEnvironmentScope } from "../../state/session";
import { Button } from "../../components/ui/button";

export function VersionDetails({
  environmentId,
  provider,
  config,
  readOnly,
}: {
  environmentId: EnvironmentId;
  provider: ServerProvider;
  config: unknown;
  readOnly: boolean;
}) {
  const gt = useGT();
  const refresh = useAtomCommand(serverEnvironment.refreshProviders, { reportFailure: false });
  const allowed = useEnvironmentScope(environmentId, AuthProvidersManageScope);
  const [state, setState] = useState<"idle" | "checking" | "failed">("idle");
  const check = async () => {
    setState("checking");
    const result = await refresh({
      environmentId,
      input: { instanceId: provider.instanceId, refreshModels: true },
    });
    setState(result._tag === "Success" ? "idle" : "failed");
  };
  const path =
    config &&
    typeof config === "object" &&
    "binaryPath" in config &&
    typeof config.binaryPath === "string"
      ? config.binaryPath.trim()
      : "";
  const advisory = provider.versionAdvisory;
  const installed =
    provider.installedVersion === undefined ? provider.version : provider.installedVersion;
  const latest = advisory?.latestVersion;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span>
        {gt`Installed`}{" "}
        <code>{provider.installed ? (installed ?? gt`Unknown`) : gt`Not installed`}</code>
      </span>
      <span>
        {gt`Latest`} <code>{latest ?? gt`Unknown`}</code>
      </span>
      {advisory?.status === "current" ? (
        <span className="text-success">{gt`Up to date`}</span>
      ) : null}
      {allowed && !readOnly ? (
        <Button
          variant="outline"
          size="xs"
          disabled={state === "checking"}
          onClick={() => void check()}
        >
          {state === "checking" ? gt`Checking…` : gt`Check for updates`}
        </Button>
      ) : null}
      {path ? <code className="w-full break-all select-text">{path}</code> : null}
      {advisory?.message || state === "failed" ? (
        <span role="status" className="w-full">
          {state === "failed" ? gt`Version check failed` : advisory?.message}
        </span>
      ) : null}
    </div>
  );
}
