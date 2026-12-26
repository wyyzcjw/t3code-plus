import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell, ThreadStructure } from "@t3tools/client-runtime/state/models";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import {
  CYBER_POLICY_CONTINUATION_PROMPT,
  findCyberPolicyRevertTarget,
  isCyberPolicyFailure,
  pickCyberPolicyFallbackModels,
  type CyberPolicyFallbackOption,
  type CyberPolicyRevertTarget,
} from "@t3tools/shared/plus/cyberPolicyRecovery";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import { RotateCcwIcon, ShieldAlertIcon } from "lucide-react";
import { useState } from "react";

import type { ComposerBannerStackItem } from "../../components/chat/ComposerBannerStack";
import { Button } from "../../components/ui/button";
import { stackedThreadToast, toastManager } from "../../components/ui/toast";
import { newMessageId } from "../../lib/utils";
import { useEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { DEFAULT_INTERACTION_MODE } from "../../types";
import { usePlusFlag } from "../usePlusFlag";

function RecoveryBannerActions({
  environmentId,
  thread,
  fallbackOptions,
  revertTarget,
  canOperate,
  onSelectProviderModel,
  onRestorePrompt,
}: {
  readonly environmentId: EnvironmentId;
  readonly thread: EnvironmentThreadShell;
  readonly fallbackOptions: ReadonlyArray<CyberPolicyFallbackOption>;
  readonly revertTarget: CyberPolicyRevertTarget | null;
  readonly canOperate: boolean;
  readonly onSelectProviderModel: (instanceId: ProviderInstanceId, model: string) => void;
  readonly onRestorePrompt: (prompt: string) => void;
}) {
  const gt = useGT();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });
  const revertCheckpoint = useOrchestrationCommand(threadEnvironment.revertCheckpoint, {
    reportFailure: false,
  });

  if (!canOperate) return null;

  const handleContinueWith = async (option: CyberPolicyFallbackOption) => {
    if (busyKey !== null) return;
    const key = `${option.selection.instanceId}:${option.selection.model}`;
    setBusyKey(key);
    onSelectProviderModel(option.selection.instanceId, option.selection.model);
    const result = await startTurn({
      environmentId,
      input: {
        threadId: thread.id,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: CYBER_POLICY_CONTINUATION_PROMPT,
          attachments: [],
        },
        modelSelection: option.selection,
        runtimeMode: thread.runtimeMode,
        interactionMode: thread.interactionMode ?? DEFAULT_INTERACTION_MODE,
        dispatchMode: "auto",
      },
    });
    setBusyKey(null);
    if (result._tag === "Failure") {
      const err = squashAtomCommandFailure(result);
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not continue on ${{ model: option.modelLabel }}`,
          description: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  };

  const handleRevertOnly = async () => {
    if (!revertTarget || busyKey !== null) return;
    setBusyKey("revert");
    const result = await revertCheckpoint({
      environmentId,
      input: {
        threadId: thread.id,
        turnCount: revertTarget.targetTurnCount,
        checkpointId: revertTarget.checkpointId,
        scopeId: revertTarget.scopeId,
        restoreFiles: false,
      },
    });
    setBusyKey(null);
    if (result._tag === "Failure") {
      const err = squashAtomCommandFailure(result);
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not revert flagged turn`,
          description: err instanceof Error ? err.message : String(err),
        }),
      );
      return;
    }
    if (revertTarget.restorePrompt.length > 0) {
      onRestorePrompt(revertTarget.restorePrompt);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {fallbackOptions.map((option) => {
        const key = `${option.selection.instanceId}:${option.selection.model}`;
        return (
          <Button
            key={key}
            type="button"
            size="xs"
            variant="default"
            disabled={busyKey !== null}
            onClick={() => void handleContinueWith(option)}
          >
            {busyKey === key ? (
              <T>Switching…</T>
            ) : (
              <T>
                Continue with <Var>{option.providerLabel}</Var> · <Var>{option.modelLabel}</Var>
              </T>
            )}
          </Button>
        );
      })}
      {revertTarget !== null ? (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={busyKey !== null}
          onClick={() => void handleRevertOnly()}
        >
          <RotateCcwIcon aria-hidden />
          {busyKey === "revert" ? <T>Reverting…</T> : <T>Revert flagged turn</T>}
        </Button>
      ) : null}
    </div>
  );
}

export function usePlusCyberPolicyRecoveryBannerItem(input: {
  readonly environmentId: EnvironmentId | null;
  readonly thread: EnvironmentThreadShell | null;
  readonly projection: ThreadStructure | null;
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly errorCode: string | null | undefined;
  readonly errorMessage: string | null | undefined;
  readonly runtimeStatus: string | null | undefined;
  readonly onSelectProviderModel: (instanceId: ProviderInstanceId, model: string) => void;
  readonly onRestorePrompt: (prompt: string) => void;
}): ComposerBannerStackItem | null {
  const enabled = usePlusFlag(input.environmentId, "plus.agent.recoveryAndSafety");
  const canOperate = useEnvironmentScope(input.environmentId, AuthOrchestrationOperateScope);
  const m = useMessages();

  if (
    !enabled ||
    input.environmentId === null ||
    input.thread === null ||
    input.runtimeStatus !== "failed" ||
    !isCyberPolicyFailure({
      errorCode: input.errorCode,
      errorMessage: input.errorMessage,
    })
  ) {
    return null;
  }

  const fallbackOptions = pickCyberPolicyFallbackModels({
    providers: input.providers,
    currentSelection: input.thread.modelSelection,
    maxChoices: 2,
  });

  const revertTarget =
    input.projection !== null
      ? findCyberPolicyRevertTarget({
          runs: input.projection.runs,
          turnItems: input.projection.turnItems,
          messages: input.projection.messages,
          checkpoints: input.projection.checkpoints,
          checkpointScopes: input.projection.checkpointScopes,
        })
      : null;

  if (fallbackOptions.length === 0 && revertTarget === null) {
    return null;
  }

  const runKey = input.thread.latestRun?.runId ?? input.thread.id;

  return {
    id: `plus-cyber-policy-recovery:${runKey}`,
    variant: "warning",
    group: "environment",
    icon: <ShieldAlertIcon />,
    title: m(msg("Safety policy flagged this turn")),
    description: m(
      msg(
        "Switch to another model to continue with recent context and subagent findings, or revert only the flagged turn without changing workspace files.",
      ),
    ),
    actions: (
      <RecoveryBannerActions
        environmentId={input.environmentId}
        thread={input.thread}
        fallbackOptions={fallbackOptions}
        revertTarget={revertTarget}
        canOperate={canOperate}
        onSelectProviderModel={input.onSelectProviderModel}
        onRestorePrompt={input.onRestorePrompt}
      />
    ),
  };
}
