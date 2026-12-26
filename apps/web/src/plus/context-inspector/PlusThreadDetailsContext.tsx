import { DetailContextRing } from "../usage-rings/DetailRings";
import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { resolveProvidersForCwd } from "@t3tools/client-runtime/providerSkills";
import { msg, T, useGT, useMessages, Var, plural, part, type Msg } from "gt-react";
import { BookOpenIcon, ChevronDownIcon, Minimize2Icon, WrenchIcon } from "lucide-react";
import { useState } from "react";

import { formatContextWindowCompactionMessage } from "../../components/chat/compaction.logic";
import { ThreadDetailsControl } from "../../components/chat/ThreadDetailsControl";
import { ThreadDetailsSection } from "../../components/chat/ThreadDetailsSection";
import {
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "../../components/chat/threadDetailsPanelStyles";
import { Button } from "../../components/ui/button";
import { stackedThreadToast, toastManager } from "../../components/ui/toast";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../../components/ui/tooltip";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import { formatContextWindowTokens } from "../../lib/contextWindow";
import { cn, newMessageId } from "../../lib/utils";
import { useThreadShell } from "../../state/entities";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { DEFAULT_INTERACTION_MODE } from "../../types";
import { buildPlusContextView, type PlusContextSegmentTone } from "./contextInspector.logic";

const SEGMENT_DOT_CLASS: Record<PlusContextSegmentTone, string> = {
  uncachedInput: "bg-primary",
  cachedInput: "bg-emerald-500",
  output: "bg-amber-500",
  reasoning: "bg-orange-500",
  otherUsed: "bg-foreground/70",
  free: "bg-muted-foreground/25",
};

const SEGMENT_LABEL: Record<PlusContextSegmentTone, string | Msg> = {
  uncachedInput: msg("Uncached input"),
  cachedInput: msg("Cached input"),
  output: msg({ context: "output tokens" })`Output`,
  reasoning: msg("Reasoning"),
  otherUsed: msg("Active context"),
  free: msg("Free space"),
};

export function PlusThreadDetailsContext({
  environmentId,
  threadId,
  providerInstanceId,
  cwd,
  usage,
  isServerThread,
  rings,
}: {
  rings?: boolean;
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly providerInstanceId: ProviderInstanceId | null;
  readonly cwd: string | null;
  readonly usage: ContextWindowSnapshot;
  readonly isServerThread: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const locale = useFormattingLocale();
  const [expanded, setExpanded] = useState(false);
  const [compacting, setCompacting] = useState(false);
  const [skillsExpanded, setSkillsExpanded] = useState(false);

  const providers = resolveProvidersForCwd(
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS,
    cwd,
  );
  const activeProvider = providers.find((entry) => entry.instanceId === providerInstanceId);
  const threadShell = useThreadShell(scopeThreadRef(environmentId, threadId));
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });

  const view = buildPlusContextView(usage);
  const usedTokensText = formatContextWindowTokens(view.usedTokens, locale);
  const maxTokensText =
    view.maxTokens !== null ? formatContextWindowTokens(view.maxTokens, locale) : null;
  const valueText =
    maxTokensText !== null ? `${usedTokensText} / ${maxTokensText}` : usedTokensText;
  const tone =
    view.usedPercent === null
      ? null
      : view.usedPercent >= 90
        ? "error"
        : view.usedPercent >= 80
          ? "warning"
          : null;

  const skills = activeProvider?.skills ?? [];
  const supportsCompactCommand =
    isServerThread &&
    Boolean(activeProvider?.slashCommands.some((command) => command.name === "compact"));
  const threadWorking = threadShell !== null && isThreadWorking(threadShell);
  const canExpand =
    view.hasMeasuredSegments ||
    skills.length > 0 ||
    supportsCompactCommand ||
    view.tokensUntilAutoCompact !== null;

  const handleCompact = async () => {
    if (!threadShell || !supportsCompactCommand || compacting || threadWorking) return;
    setCompacting(true);
    const result = await startTurn({
      environmentId,
      input: {
        threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: "/compact",
          attachments: [],
        },
        modelSelection: threadShell.modelSelection,
        runtimeMode: threadShell.runtimeMode,
        interactionMode: threadShell.interactionMode ?? DEFAULT_INTERACTION_MODE,
        dispatchMode: "auto",
      },
    });
    setCompacting(false);
    if (result._tag === "Failure") {
      const error = squashAtomCommandFailure(result);
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not compact session`,
          description: error instanceof Error ? error.message : String(error),
        }),
      );
      return;
    }
    toastManager.add(
      stackedThreadToast({
        type: "success",
        title: gt`Compacting session context`,
      }),
    );
  };

  const progressBar = (
    <span className="relative flex h-[3px] w-full gap-px overflow-hidden rounded-full bg-muted-foreground/30 dark:bg-muted-foreground/20">
      {view.hasMeasuredSegments ? (
        view.barSegments.map((seg) => (
          <span
            key={seg.id}
            className={cn("h-full shrink-0", SEGMENT_DOT_CLASS[seg.id])}
            style={{ width: `${seg.barWidthPercent}%` }}
          />
        ))
      ) : view.usedPercent !== null && view.usedPercent > 0 ? (
        <span
          className={cn(
            "h-full rounded-full",
            tone === "error"
              ? "bg-error"
              : tone === "warning"
                ? "bg-warning"
                : "bg-muted-foreground",
          )}
          style={{ width: `max(${view.usedPercent}%, 6px)` }}
        />
      ) : null}
      {view.autoCompactTickPercent !== null ? (
        <span
          aria-hidden
          className="absolute -top-[3px] h-[9px] w-px -translate-x-1/2 bg-foreground/75"
          style={{ left: `clamp(0.5px, ${view.autoCompactTickPercent}%, calc(100% - 0.5px))` }}
        />
      ) : null}
    </span>
  );

  const tooltipContent = (
    <div className="flex flex-col gap-0.5">
      <span className="text-foreground">
        {view.usedPercent !== null
          ? gt`Context: ${{ used: view.usedPercent }}% used`
          : gt`Context: ${{ usedTokens: usedTokensText }} tokens used`}
      </span>
      {view.maxTokens !== null ? (
        <span className="text-muted-foreground">
          {gt`${{ used: view.usedTokens.toLocaleString(locale) }} of ${{ max: view.maxTokens.toLocaleString(locale) }} tokens`}
        </span>
      ) : null}
      {view.autoCompactThreshold !== null ? (
        <span className="text-muted-foreground">
          {formatContextWindowCompactionMessage(view.autoCompactThreshold, m, locale)}
        </span>
      ) : null}
    </div>
  );

  return (
    <ThreadDetailsSection
      headingId="thread-details-context-heading"
      title={gt`Context window`}
      showHeading={false}
      data-thread-details-compact-rows
    >
      <div className="flex flex-col text-xs">
        <Tooltip>
          <TooltipTrigger
            render={
              canExpand ? (
                <ThreadDetailsControl
                  variant="ghost"
                  size="sm"
                  part="row"
                  className={rings ? "min-h-11" : undefined}
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                />
              ) : (
                <div
                  tabIndex={0}
                  className={
                    rings
                      ? "flex min-h-11 items-center px-2.5"
                      : "grid h-6 grid-cols-[auto_minmax(3rem,1fr)_auto] items-center gap-x-3 rounded-lg px-2.5 outline-none hover:bg-black/[0.035] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:bg-white/[0.08]"
                  }
                />
              )
            }
          >
            {rings && view.usedPercent !== null ? (
              <DetailContextRing used={view.usedPercent} tokens={valueText} />
            ) : (
              <>
                {" "}
                <span
                  className={cn("truncate text-muted-foreground", THREAD_DETAILS_PANEL_LABEL_CLASS)}
                >
                  {gt({ context: "context window row label" })`Context`}
                </span>
                <span className="min-w-12 flex-1">{progressBar}</span>
                <span
                  className={cn(
                    "shrink-0 font-medium whitespace-nowrap tabular-nums",
                    tone === "error"
                      ? "text-error-foreground"
                      : tone === "warning"
                        ? "text-warning-foreground"
                        : "text-foreground/80",
                  )}
                >
                  {valueText}
                </span>
              </>
            )}
            {canExpand ? (
              <ChevronDownIcon
                aria-hidden
                className={cn(
                  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
                  "transition-transform motion-reduce:transition-none",
                  !expanded && "-rotate-90",
                )}
              />
            ) : null}
          </TooltipTrigger>
          <TooltipPopup side="left" sideOffset={16}>
            {tooltipContent}
          </TooltipPopup>
        </Tooltip>

        {expanded && canExpand ? (
          <div className="mt-1 flex flex-col gap-1.5 px-2.5 pb-1.5">
            {view.detailRows.length > 0 ? (
              <div className="flex flex-col gap-1">
                {view.detailRows.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                      <span
                        aria-hidden
                        className={cn("size-2 shrink-0 rounded-full", SEGMENT_DOT_CLASS[row.id])}
                      />
                      <span className="truncate">{m(SEGMENT_LABEL[row.id])}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-foreground/85">
                      {formatContextWindowTokens(row.tokens, locale)}
                      {row.percentOfMax !== null ? (
                        <span className="ml-1 text-muted-foreground">({row.percentOfMax}%)</span>
                      ) : null}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {view.toolUses !== null && view.toolUses > 0 ? (
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <WrenchIcon className="size-3 shrink-0" aria-hidden />
                  <T>Tool calls</T>
                </span>
                <span className="tabular-nums text-foreground/85">{view.toolUses}</span>
              </div>
            ) : null}

            {skills.length > 0 ? (
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-expanded={skillsExpanded}
                  onClick={() => setSkillsExpanded(!skillsExpanded)}
                  className="flex items-center justify-between gap-2 rounded-md py-0.5 text-left text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpenIcon className="size-3 shrink-0" aria-hidden />
                    <T>Available skills</T>
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums text-foreground/85">
                    {gt`${plural({ count: skills.length }, { one: part`${{ count: skills.length }} skill`, other: part`${{ count: skills.length }} skills` })}`}
                    <ChevronDownIcon
                      aria-hidden
                      className={cn(
                        "size-3 transition-transform motion-reduce:transition-none",
                        !skillsExpanded && "-rotate-90",
                      )}
                    />
                  </span>
                </button>
                {skillsExpanded ? (
                  <div className="flex max-h-32 flex-col gap-0.5 overflow-y-auto pl-4 text-2xs text-muted-foreground">
                    {skills.map((skill) => (
                      <span key={skill.name} className="truncate">
                        {skill.name}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {view.tokensUntilAutoCompact !== null || supportsCompactCommand ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-1.5">
                {view.tokensUntilAutoCompact !== null ? (
                  <span className="text-2xs text-muted-foreground tabular-nums">
                    <T>
                      <Var>{formatContextWindowTokens(view.tokensUntilAutoCompact, locale)}</Var>{" "}
                      until auto-compact
                    </T>
                  </span>
                ) : (
                  <span className="text-2xs text-muted-foreground">
                    <T>Manual compaction available</T>
                  </span>
                )}
                {supportsCompactCommand && canOperate ? (
                  <Button
                    type="button"
                    size="micro"
                    variant="outline"
                    disabled={compacting || threadWorking}
                    onClick={() => void handleCompact()}
                  >
                    <Minimize2Icon aria-hidden />
                    {compacting ? <T>Compacting…</T> : <T>Compact session</T>}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </ThreadDetailsSection>
  );
}
