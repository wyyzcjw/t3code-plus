import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import { runAtomCommand, squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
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
import { msg } from "gt-i18n";
import { useState } from "react";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { serverEnvironment } from "../../state/server.ts";
import { environmentThreadDetails, threadEnvironment } from "../../state/threads.ts";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { useNitroPlusFlag } from "../useNitroPlusFlag.ts";

function randomMessageId() {
  return MessageId.make(`msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
}

export function PlusCyberPolicyRecoveryCard(props: {
  readonly thread: EnvironmentThreadShell;
  readonly environmentId: EnvironmentId;
}) {
  const { thread, environmentId } = props;
  const enabled = useNitroPlusFlag(environmentId, "plus.agent.recoveryAndSafety");
  const providers = useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? [];
  const detail = useAtomValue(
    environmentThreadDetails.quietThreadAtom(scopeThreadRef(environmentId, thread.id)),
  );
  const theme = useTheme();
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
    const result = await runAtomCommand(appAtomRegistry, threadEnvironment.startTurn, {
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
      setError(errorDisplayMessage(cause, m) ?? m(msg("Could not switch model and continue.")));
    }
  };

  const handleRevert = async () => {
    if (!revertTarget || busyKey !== null) return;
    setBusyKey("revert");
    setError(null);
    const result = await runAtomCommand(appAtomRegistry, threadEnvironment.revertCheckpoint, {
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
      setError(errorDisplayMessage(cause, m) ?? m(msg("Could not revert flagged turn.")));
    }
  };

  return (
    <View
      layout={{
        marginLeft: 12,
        marginRight: 12,
        marginBottom: 8,
        paddingLeft: 14,
        paddingRight: 14,
        paddingTop: 12,
        paddingBottom: 12,
        gap: 10,
        borderWidth: 1,
      }}
      style={{
        background: theme.warningBackground,
        borderColor: theme.warningBorder,
        cornerRadius: 16,
      }}
    >
      <View layout={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <Icon name="exclamationmark.shield.fill" size={16} color={theme.warningForeground} />
        <View layout={{ flex: 1, gap: 2 }}>
          <Text fontSize={14} fontWeight="semibold" color={theme.warningForeground}>
            {m(msg("Safety policy flagged this turn"))}
          </Text>
          <Text fontSize={12} color={theme.warningForeground} numberOfLines={0}>
            {m(
              msg(
                "Continue on another provider with recent context and subagent findings, or revert only the flagged turn.",
              ),
            )}
          </Text>
        </View>
      </View>

      <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {fallbackOptions.map((option) => {
          const key = `${option.selection.instanceId}:${option.selection.model}`;
          return (
            <Pressable
              key={key}
              onPress={() => void handleContinue(option)}
              layout={{
                minHeight: 34,
                paddingLeft: 12,
                paddingRight: 12,
                justifyContent: "center",
                alignItems: "center",
              }}
              style={{
                background: theme.foreground,
                cornerRadius: 17,
                opacity: busyKey !== null ? 0.5 : 1,
              }}
            >
              <Text fontSize={12} fontWeight="medium" color={theme.screen}>
                {busyKey === key
                  ? m(msg("Switching…"))
                  : m(
                      msg`Continue with ${{ provider: option.providerLabel }} · ${{ model: option.modelLabel }}`,
                    )}
              </Text>
            </Pressable>
          );
        })}

        {revertTarget !== null ? (
          <Pressable
            onPress={() => void handleRevert()}
            layout={{
              minHeight: 34,
              paddingLeft: 12,
              paddingRight: 12,
              justifyContent: "center",
              alignItems: "center",
              borderWidth: 1,
            }}
            style={{
              borderColor: theme.warningBorder,
              cornerRadius: 17,
              opacity: busyKey !== null ? 0.5 : 1,
            }}
          >
            <Text fontSize={12} fontWeight="medium" color={theme.warningForeground}>
              {busyKey === "revert" ? m(msg("Reverting…")) : m(msg("Revert flagged turn"))}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text fontSize={12} color={theme.warningForeground} numberOfLines={0}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
