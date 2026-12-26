import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { MessageId, type EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  CYBER_POLICY_CONTINUATION_PROMPT,
  findCyberPolicyRevertTarget,
  isCyberPolicyFailure,
  pickCyberPolicyFallbackModels,
  type CyberPolicyFallbackOption,
} from "@t3tools/shared/plus/cyberPolicyRecovery";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { T, useGT, useMessages, Var } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { serverEnvironment } from "../../state/server";
import { environmentThreadDetails, threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useMobileFlag } from "../useMobileFlag";

function randomMessageId() {
  return MessageId.make(`msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
}

export function PlusCyberPolicyRecoveryCard({
  thread,
  environmentId,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly environmentId: EnvironmentId;
}) {
  const enabled = useMobileFlag("plus.agent.recoveryAndSafety", environmentId);
  const providers = useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? [];
  const detail = useAtomValue(
    environmentThreadDetails.quietThreadAtom(scopeThreadRef(environmentId, thread.id)),
  );
  const startTurn = useAtomCommand(threadEnvironment.startTurn, { reportFailure: false });
  const revertCheckpoint = useAtomCommand(threadEnvironment.revertCheckpoint, {
    reportFailure: false,
  });
  const gt = useGT();
  const m = useMessages();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (
    !enabled ||
    thread.runtime?.status !== "failed" ||
    !isCyberPolicyFailure({
      errorCode: thread.runtime.lastErrorCode,
      errorMessage: thread.runtime.lastError,
    })
  ) {
    return null;
  }

  const fallbackOptions = pickCyberPolicyFallbackModels({
    providers,
    currentSelection: thread.modelSelection,
    maxChoices: 2,
  });
  const revertTarget = detail
    ? findCyberPolicyRevertTarget({
        runs: detail.projection.runs,
        turnItems: detail.projection.turnItems,
        messages: detail.projection.messages,
        checkpoints: detail.projection.checkpoints,
        checkpointScopes: detail.projection.checkpointScopes,
      })
    : null;

  if (fallbackOptions.length === 0 && revertTarget === null) return null;

  const handleContinue = async (option: CyberPolicyFallbackOption) => {
    if (busyKey !== null) return;
    const key = `${option.selection.instanceId}:${option.selection.model}`;
    setBusyKey(key);
    setError(null);
    const result = await startTurn({
      environmentId,
      input: {
        threadId: thread.id,
        message: {
          messageId: randomMessageId(),
          role: "user",
          text: CYBER_POLICY_CONTINUATION_PROMPT,
          attachments: [],
        },
        modelSelection: option.selection,
        runtimeMode: thread.runtimeMode,
        interactionMode: thread.interactionMode ?? "default",
        dispatchMode: "auto",
      },
    });
    setBusyKey(null);
    if (AsyncResult.isFailure(result)) {
      const cause = squashAtomCommandFailure(result);
      setError(errorDisplayMessage(cause, m) ?? gt`Could not switch model and continue.`);
    }
  };

  const handleRevert = async () => {
    if (!revertTarget || busyKey !== null) return;
    setBusyKey("revert");
    setError(null);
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
    if (AsyncResult.isFailure(result)) {
      const cause = squashAtomCommandFailure(result);
      setError(errorDisplayMessage(cause, m) ?? gt`Could not revert flagged turn.`);
    }
  };

  return (
    <View className="mx-3 mb-2 gap-2.5 rounded-2xl border border-warning-border bg-warning px-3.5 py-3">
      <View className="flex-row items-start gap-2.5">
        <SymbolView
          name="exclamationmark.shield.fill"
          size={17}
          tintColorClassName="accent-warning-foreground"
        />
        <View className="min-w-0 flex-1 gap-1">
          <Text className="text-sm font-t3-bold text-warning-foreground">
            <T>Safety policy flagged this turn</T>
          </Text>
          <Text className="text-xs text-warning-foreground/90">
            <T>
              Continue on another provider with recent context and subagent findings, or revert only
              the flagged turn.
            </T>
          </Text>
        </View>
      </View>

      <View className="flex-row flex-wrap items-center gap-2">
        {fallbackOptions.map((option) => {
          const key = `${option.selection.instanceId}:${option.selection.model}`;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              disabled={busyKey !== null}
              onPress={() => void handleContinue(option)}
              className="min-h-9 items-center justify-center rounded-full bg-foreground px-3.5 py-1.5 active:opacity-75 disabled:opacity-50"
            >
              <Text className="text-xs font-t3-medium text-background">
                {busyKey === key ? (
                  <T>Switching…</T>
                ) : (
                  <T>
                    Continue with <Var>{option.providerLabel}</Var> · <Var>{option.modelLabel}</Var>
                  </T>
                )}
              </Text>
            </Pressable>
          );
        })}

        {revertTarget !== null ? (
          <Pressable
            accessibilityRole="button"
            disabled={busyKey !== null}
            onPress={() => void handleRevert()}
            className="min-h-9 items-center justify-center rounded-full border border-warning-border bg-background/70 px-3.5 py-1.5 active:opacity-75 disabled:opacity-50"
          >
            <Text className="text-xs font-t3-medium text-foreground">
              {busyKey === "revert" ? <T>Reverting…</T> : <T>Revert flagged turn</T>}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {error ? <Text className="text-xs text-destructive">{error}</Text> : null}
    </View>
  );
}
