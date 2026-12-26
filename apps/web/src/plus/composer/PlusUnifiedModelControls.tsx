// E4 unified model/effort/speed popover aligned 1:1 with t3code-enhancer's
// `T3UnifiedModelControls` (288px dual-view card, 24px track,
// colored Fast/Ultrafast bolts, 2x2 harness grid, one-click reset).
import { EffortSlider } from "./EffortSlider";
import { normalizeProviderAccentColor } from "@t3tools/client-runtime/state/provider-instance-display";
import { remainingPercent } from "@t3tools/shared/usageLimits";
import {
  useComposerQuota,
  type PlusComposerQuotaRingProps,
} from "../usage-rings/PlusComposerUsage";
import {
  formatQuotaWindowShortTag,
  pairedPoolWindows,
  quotaRingColor,
  selectPrimaryQuotaForModel,
} from "../usage-rings/composerUsage.logic";
import { resolveTopbarMode } from "../usage-rings/usageRings.logic";
import { isPlusEnabled, resolvePlusValue } from "../registry";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  columnControls,
  ComposerOptionRows,
  ComposerSpeedControl,
} from "../../components/chat/ComposerModelEffort";
import { PlusFastBoltIcon, speedTierSelectedStyle } from "./PlusComposerControls";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import {
  isPlusProviderOrderEnabled,
  readProviderInstanceOrder,
} from "@t3tools/shared/plus/providerOrder";
import {
  favoriteModelOrderKey,
  isPlusFavoriteModelOrderEnabled,
  readFavoriteModelOrder,
  sortByFavoriteModelOrder,
} from "@t3tools/shared/plus/favoriteModelOrder";
import { ANTIGRAVITY_DEFAULT_MODEL } from "@t3tools/contracts/model";
import type { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { T, useGT, useMessages } from "gt-react";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  PlusIcon,
  Settings2Icon,
  WorkflowIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Popover, PopoverPopup, PopoverTrigger } from "../../components/ui/popover";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { Switch } from "../../components/ui/switch";
import type { ComposerControlSize } from "../../components/chat/ComposerControl";
import { takeOpenTarget, useComposerMenuProps } from "../../components/chat/composerEventScope";
import { resolveModelPickerSelectedModel } from "../../components/chat/ModelPickerContent";
import { ProviderInstanceIcon } from "../../components/chat/ProviderInstanceIcon";
import type { ModelEsque } from "../../components/chat/providerIconUtils";
import { retainedModelWhileProviderLocked } from "../../components/chat/ProviderModelPicker.logic";
import {
  ULTRATHINK_IN_BODY_NOTE,
  useTraitsSelection,
  type TraitsSelectionInput,
} from "../../components/chat/TraitsPicker";
import { cn } from "../../lib/utils";
import {
  isProviderInstancePickerVisible,
  resolveProviderInstanceInitials,
  shouldShowInstanceBadge,
  type ProviderInstanceEntry,
} from "../../providerInstances";

import {
  applyProviderOrder,
  buildEffortSliderSteps,
  buildSpeedTiers,
  effortSliderIndex,
  effortStepAtIndex,
  moveProviderOrder,
  resolveDefaultEffortIndex,
  resolveDefaultSpeedTier,
  shouldShowUltracode,
  type EffortSliderStep,
  type SpeedTier,
  type SpeedTierId,
} from "./composer.logic";

const PROVIDER_ORDER_STORAGE_KEY = "tplus-code:composer-provider-order";
const LEGACY_PROVIDER_ORDER_STORAGE_KEY = "tcode-plus:composer-provider-order";
const HARNESS_COLLAPSED_LIMIT = 4;
const COMPACT_SELECT_ID = "cyberAccessProgram";

type TraitsSelection = ReturnType<typeof useTraitsSelection>;

function readSavedProviderOrder(): ReadonlyArray<string> {
  try {
    const raw =
      window.localStorage.getItem(PROVIDER_ORDER_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_PROVIDER_ORDER_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeSavedProviderOrder(order: ReadonlyArray<string>): void {
  try {
    window.localStorage.setItem(PROVIDER_ORDER_STORAGE_KEY, JSON.stringify(order));
  } catch {
    // Ignore storage quota / privacy mode failures.
  }
}

function PlusResetArcIcon(props: { readonly size?: number }) {
  const size = props.size ?? 18;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.45}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <path d="M3.4 10a6.6 6.6 0 1 0 1.5-4.3" />
      <path d="M4.9 2.5v3.2h3.2" />
    </svg>
  );
}

function speedTierTextColor(tier: SpeedTierId): string | undefined {
  if (tier === "fast") return "var(--plus-speed-fast-fg)";
  if (tier === "ultrafast") return "var(--plus-speed-ultrafast-fg)";
  return undefined;
}

export interface PlusUnifiedModelControlsProps {
  readonly activeInstanceId: ProviderInstanceId;
  readonly model: string;
  readonly lockedProvider: ProviderDriverKind | null;
  readonly instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  readonly modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<ModelEsque>>;
  readonly traits: TraitsSelectionInput | null;
  readonly size: ComposerControlSize;
  readonly disabled: boolean;
  readonly open?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly onSelectProviderModel: (
    instanceId: ProviderInstanceId,
    model: string,
    options?: { focusComposer?: boolean },
  ) => void;
  readonly getModelDisabledReason?:
    | ((instanceId: ProviderInstanceId, model: string) => string | null)
    | undefined;
  readonly onOpenProviderSetup?: ((instanceId: ProviderInstanceId) => void) | undefined;
  readonly onAddProvider?: (() => void) | undefined;
  readonly instanceIndicatorBackground?: string | undefined;
  readonly triggerClassName?: string | undefined;
  readonly triggerShortcuts?: string | undefined;
  readonly environmentId: EnvironmentId;
  readonly cwd: string | null;
  readonly lockedContinuationGroupKey?: string | null | undefined;
  readonly onAddModel?: ((id: ProviderInstanceId, slug: string) => void) | undefined;
  readonly showSpeedTiers: boolean;
  readonly ultracodeSubSwitchEnabled: boolean;
}

function EffortLabel({ text }: { text: string }) {
  const [pair, setPair] = useState({ current: text, previous: "", sequence: 0 });
  if (pair.current !== text)
    setPair({ current: text, previous: pair.current, sequence: pair.sequence + 1 });
  return (
    <span className="inline-grid items-center">
      {pair.previous ? (
        <span
          key={"out" + pair.sequence}
          data-e4-eff-out=""
          aria-hidden="true"
          onAnimationEnd={() => setPair((prev) => ({ ...prev, previous: "" }))}
        >
          {pair.previous}
        </span>
      ) : null}
      <span key={pair.sequence} data-e4-eff-in={pair.sequence > 0}>
        {pair.current}
      </span>
    </span>
  );
}

const SPEED_BTN_CLASS =
  "inline-flex h-6.25 flex-auto min-w-0 cursor-pointer items-center justify-center gap-1 rounded-md px-1.5 text-xs font-medium leading-none whitespace-nowrap text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-45 data-[checked=true]:bg-background data-[checked=true]:text-foreground data-[checked=true]:shadow-xs dark:data-[checked=true]:bg-white/14";

function PlusUnifiedModelControlsView(
  props: PlusUnifiedModelControlsProps & { readonly traitsSelection: TraitsSelection | null },
) {
  const gt = useGT();
  const m = useMessages();
  const composerMenuProps = useComposerMenuProps();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const panelOpen = props.open !== undefined ? props.open : uncontrolledOpen;

  const [view, setView] = useState<"effort" | "models">("effort");
  const [viewedInstanceId, setViewedInstanceId] = useState<ProviderInstanceId>(
    props.activeInstanceId,
  );
  const [resetSeq, setResetSeq] = useState(0);
  const [boltSeq, setBoltSeq] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [harnessesExpanded, setHarnessesExpanded] = useState(false);
  const [providerOrder, setProviderOrder] = useState<ReadonlyArray<string>>(readSavedProviderOrder);
  const [providerDrag, setProviderDrag] = useState<{
    readonly from: string | null;
    readonly over: string | null;
  }>({ from: null, over: null });
  const pendingReset = useRef<{ key: string; timer: number } | null>(null);

  const traitsReady =
    props.traitsSelection && !props.traitsSelection.modelIsUnavailable
      ? props.traitsSelection
      : null;

  const { effort, others } = columnControls(
    traitsReady?.selectDescriptors ?? [],
    traitsReady?.booleanDescriptors ?? [],
  );
  const effortDescriptor = effort?.descriptor;
  const selectEffort = effortDescriptor?.type === "select" ? effortDescriptor : null;
  const booleanEffort = effortDescriptor?.type === "boolean" ? effortDescriptor : null;

  const effortSteps: ReadonlyArray<EffortSliderStep> = selectEffort
    ? buildEffortSliderSteps({
        options: selectEffort.options,
        promptInjectedValues: selectEffort.promptInjectedValues,
      })
    : booleanEffort
      ? [
          {
            id: "off",
            label: gt({ context: "option state" })`Off`,
            isDefault: false,
            disabled: false,
          },
          {
            id: "on",
            label: gt({ context: "option state" })`On`,
            isDefault: true,
            disabled: false,
          },
        ]
      : [];

  const currentEffortId = selectEffort
    ? traitsReady?.selectValue(selectEffort)
    : booleanEffort
      ? booleanEffort.currentValue === true
        ? "on"
        : "off"
      : null;
  const effortIndex = effortSteps.length > 0 ? effortSliderIndex(effortSteps, currentEffortId) : 0;
  const defaultEffortIndex = effortSteps.length > 0 ? resolveDefaultEffortIndex(effortSteps) : 0;
  const activeEffortStep = effortSteps[effortIndex] ?? null;
  const persistent =
    selectEffort?.id === "reasoningEffort" && effortSteps.length > 1
      ? effortSteps.find((step) => step.id === "persistent")
      : undefined;
  const ordinary = persistent ? effortSteps.filter((step) => step !== persistent) : effortSteps;
  const locked = !!persistent && activeEffortStep === persistent;
  const [restore, setRestore] = useState<{ model: string; id: string } | null>(null);
  const modelKey = JSON.stringify([props.environmentId, props.activeInstanceId, props.model]);
  const savedId = restore?.model === modelKey ? restore.id : null;
  const index = ordinary.findIndex((step) => step.id === (locked ? savedId : activeEffortStep?.id));
  const ordinaryIndex = index < 0 ? ordinary.length - 1 : index;
  const maxEffort = ordinary.length >= 3 && ordinaryIndex === ordinary.length - 1;
  const effortTier = locked ? "cosmic" : maxEffort ? "max" : "normal";
  const activeEffortLabel = activeEffortStep?.label ?? "";
  const effortLocked =
    selectEffort !== null &&
    selectEffort.id === traitsReady?.primarySelectDescriptor?.id &&
    traitsReady?.ultrathinkInBodyText === true;

  const speedSelect =
    traitsReady?.selectDescriptors.find((descriptor) => descriptor.id === "serviceTier") ?? null;
  const fastToggle =
    traitsReady?.booleanDescriptors.find((descriptor) => descriptor.id === "fastMode") ?? null;
  const ultracodeToggle =
    traitsReady?.booleanDescriptors.find((descriptor) => descriptor.id === "ultracode") ?? null;

  const speedTiers: ReadonlyArray<SpeedTier> =
    traitsReady && (speedSelect || fastToggle)
      ? (buildSpeedTiers({
          ...(speedSelect
            ? {
                serviceTierOptions: speedSelect.options,
                serviceTierValue: traitsReady.selectValue(speedSelect),
              }
            : {}),
          ...(fastToggle ? { fastModeValue: fastToggle.currentValue === true } : {}),
        }) ?? [])
      : [];
  const hasSpeed = speedTiers.length > 1;
  const activeSpeedTier = speedTiers.find((tier) => tier.selected) ?? speedTiers[0] ?? null;
  const defaultSpeedTier = hasSpeed
    ? resolveDefaultSpeedTier(speedTiers, speedSelect?.options)
    : null;
  const speedTierId: SpeedTierId = activeSpeedTier?.id ?? "standard";
  const fastActive = hasSpeed && speedTierId !== "standard";

  const showUltracode =
    ultracodeToggle !== null &&
    shouldShowUltracode({
      supported: true,
      subSwitchEnabled: props.ultracodeSubSwitchEnabled,
      currentlyOn: ultracodeToggle.currentValue === true,
    });

  const canShowSlider = effortSteps.length > 0;
  const canShowSpeed = props.showSpeedTiers && hasSpeed;
  const showEffortView = canShowSlider || hasSpeed || showUltracode;

  const activeEntry =
    props.instanceEntries.find((entry) => entry.instanceId === props.activeInstanceId) ?? null;
  const activeInstanceModels = props.modelOptionsByInstance.get(props.activeInstanceId) ?? [];
  const selectedModelObj =
    resolveModelPickerSelectedModel({
      driverKind: activeEntry?.driverKind,
      model: props.model,
      options: activeInstanceModels,
    }) ??
    retainedModelWhileProviderLocked(activeEntry, props.model) ??
    (activeEntry?.driverKind === "opencode" || activeEntry?.driverKind === "antigravity"
      ? undefined
      : activeInstanceModels[0]);

  const modelTitle = selectedModelObj
    ? selectedModelObj.name || selectedModelObj.slug
    : props.model === ANTIGRAVITY_DEFAULT_MODEL
      ? gt`Select model`
      : props.model || activeEntry?.displayName || gt`Select model`;

  const setPanelOpen = (next: boolean) => {
    if (next) {
      setViewedInstanceId(props.activeInstanceId);
      setSearchQuery("");
      setView(showEffortView ? "effort" : "models");
    }
    if (props.open === undefined) setUncontrolledOpen(next);
    props.onOpenChange?.(next);
  };

  const commitEffortIndex = (nextIndex: number) => {
    if (props.disabled || effortLocked || !traitsReady) return;
    const step = effortStepAtIndex(effortSteps, nextIndex, nextIndex >= effortIndex ? 1 : -1);
    if (!step || step.id === currentEffortId) return;
    if (selectEffort) {
      traitsReady.changeSelect(selectEffort, step.id);
    } else if (booleanEffort) {
      traitsReady.changeBoolean(booleanEffort.id, step.id === "on");
    }
  };

  const selectSpeedTier = (tier: SpeedTier) => {
    if (props.disabled || !traitsReady || tier.selected) return;
    if (speedSelect && typeof tier.value === "string") {
      traitsReady.changeSelect(speedSelect, tier.value);
    } else if (fastToggle && typeof tier.value === "boolean") {
      traitsReady.changeBoolean(fastToggle.id, tier.value);
    }
  };

  const cycleSpeedTier = () => {
    if (props.disabled || !hasSpeed) return;
    const currentIdx = speedTiers.findIndex((tier) => tier.selected);
    const nextTier = speedTiers[(currentIdx + 1) % speedTiers.length];
    if (nextTier) selectSpeedTier(nextTier);
  };

  const effortNeedsReset = canShowSlider && !effortLocked && effortIndex !== defaultEffortIndex;
  const speedNeedsReset =
    canShowSpeed && defaultSpeedTier !== null && activeSpeedTier?.value !== defaultSpeedTier.value;
  const canReset = !props.disabled && (effortNeedsReset || speedNeedsReset);

  const clearReset = () => {
    if (pendingReset.current) window.clearTimeout(pendingReset.current.timer);
    pendingReset.current = null;
  };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clear the provider acknowledgement timeout on unmount
  useEffect(
    () => () => {
      if (pendingReset.current) window.clearTimeout(pendingReset.current.timer);
    },
    [],
  );
  const handleReset = () => {
    if (!canReset) return;
    clearReset();
    if (effortNeedsReset) {
      if (speedNeedsReset)
        pendingReset.current = {
          key: modelKey,
          timer: window.setTimeout(() => {
            pendingReset.current = null;
          }, 2000),
        };
      commitEffortIndex(defaultEffortIndex);
      return;
    }
    if (speedNeedsReset && defaultSpeedTier) {
      selectSpeedTier(defaultSpeedTier);
    }
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- useTraitsSelection closes over render-time options, so resetting speed waits for the effort reset commit
  useEffect(() => {
    if (!pendingReset.current) return;
    if (!panelOpen || props.disabled || pendingReset.current.key !== modelKey || !speedNeedsReset) {
      clearReset();
      return;
    }
    if (effortNeedsReset) return;
    clearReset();
    if (defaultSpeedTier) selectSpeedTier(defaultSpeedTier);
  }, [
    clearReset,
    modelKey,
    panelOpen,
    props.disabled,
    effortNeedsReset,
    speedNeedsReset,
    defaultSpeedTier,
    selectSpeedTier,
  ]);

  const fallbackSpeedLabels: Readonly<Record<SpeedTierId, string>> = {
    standard: gt({ context: "response speed" })`Standard`,
    fast: gt({ context: "response speed" })`Fast`,
    ultrafast: gt({ context: "response speed" })`Ultrafast`,
  };

  const plus = useEnvironmentSettings(props.environmentId, (settings) => settings.plus);
  const syncedProviderOrder = isPlusProviderOrderEnabled(plus)
    ? readProviderInstanceOrder(plus)
    : [];
  const syncedFavoriteModelOrder = isPlusFavoriteModelOrderEnabled(plus)
    ? readFavoriteModelOrder(plus)
    : [];
  const effectiveProviderOrder =
    syncedProviderOrder.length > 0 ? syncedProviderOrder : providerOrder;
  const sortedEntries = applyProviderOrder(props.instanceEntries, effectiveProviderOrder);
  const enabledEntries = sortedEntries.filter(
    (entry) =>
      isProviderInstancePickerVisible(entry) &&
      (entry.instanceId === props.activeInstanceId || entry.isAvailable),
  );
  const isLockedOut = (entry: ProviderInstanceEntry) =>
    Boolean(
      props.lockedProvider &&
      (entry.driverKind !== props.lockedProvider ||
        (props.lockedContinuationGroupKey &&
          entry.continuationGroupKey !== props.lockedContinuationGroupKey)) &&
      entry.instanceId !== props.activeInstanceId,
    );
  const viewedEntry =
    enabledEntries.find((entry) => entry.instanceId === viewedInstanceId && !isLockedOut(entry)) ??
    enabledEntries.find((entry) => entry.instanceId === props.activeInstanceId) ??
    enabledEntries.find((entry) => !isLockedOut(entry)) ??
    null;
  const effectiveViewedId = viewedEntry?.instanceId ?? props.activeInstanceId;
  const normQ = searchQuery.trim().toLowerCase();
  const rawViewedModels = (
    panelOpen && (viewedEntry || !activeEntry)
      ? (props.modelOptionsByInstance.get(effectiveViewedId) ?? [])
      : []
  ).filter((candidate) => !candidate.isUnavailable && candidate.slug !== ANTIGRAVITY_DEFAULT_MODEL);
  const matchingModels = !normQ
    ? rawViewedModels
    : rawViewedModels.filter((candidate) => {
        return `${candidate.name} ${candidate.slug}`.toLowerCase().includes(normQ);
      });
  const filteredModels =
    !normQ && syncedFavoriteModelOrder.length > 0
      ? sortByFavoriteModelOrder(
          matchingModels,
          (candidate) => favoriteModelOrderKey(effectiveViewedId, candidate.slug),
          syncedFavoriteModelOrder,
        )
      : matchingModels;

  const hasMoreHarnesses = enabledEntries.length > HARNESS_COLLAPSED_LIMIT;
  let orderedHarnesses = enabledEntries;
  if (hasMoreHarnesses && viewedEntry) {
    const pinnedIdx = enabledEntries.indexOf(viewedEntry);
    if (pinnedIdx >= HARNESS_COLLAPSED_LIMIT) {
      const next = [...enabledEntries];
      next.splice(pinnedIdx, 1);
      next.splice(HARNESS_COLLAPSED_LIMIT - 1, 0, viewedEntry);
      orderedHarnesses = next;
    }
  }
  const visibleHarnesses =
    harnessesExpanded || !hasMoreHarnesses
      ? orderedHarnesses
      : orderedHarnesses.slice(0, HARNESS_COLLAPSED_LIMIT);

  const moveProvider = (fromId: string, toId: string) => {
    const currentIds = sortedEntries.map((entry) => entry.instanceId);
    const nextOrder = moveProviderOrder(currentIds, fromId, toId);
    if (nextOrder === currentIds) return;
    setProviderOrder(nextOrder);
    writeSavedProviderOrder(nextOrder);
  };

  const activeShowBadge =
    activeEntry !== null && shouldShowInstanceBadge(activeEntry, props.instanceEntries);
  const activeBadgeText =
    activeEntry !== null && activeShowBadge
      ? resolveProviderInstanceInitials(activeEntry, props.instanceEntries)
      : undefined;

  const quotaEnabled =
    resolveTopbarMode({
      dataLayer: isPlusEnabled(plus, "plus.usage.dataLayer"),
      topbar: resolvePlusValue(plus, "plus.usage.topbar"),
    }) === "rings";
  const isEffortView = view === "effort" && showEffortView;

  const activeSpeedLabel = activeSpeedTier?.label ?? fallbackSpeedLabels[speedTierId];
  const triggerAriaLabel = activeEffortLabel
    ? fastActive && props.showSpeedTiers
      ? `${modelTitle} · ${activeEffortLabel} · ${activeSpeedLabel}`
      : `${modelTitle} · ${activeEffortLabel}`
    : fastActive && props.showSpeedTiers
      ? `${modelTitle} · ${activeSpeedLabel}`
      : modelTitle;

  return (
    <Popover
      open={panelOpen}
      onOpenChange={setPanelOpen}
      onOpenChangeComplete={(open) => {
        const target = takeOpenTarget(triggerRef.current);
        if (open && target === "effort")
          popupRef.current
            ?.querySelector<HTMLElement>('[role="slider"]:not([aria-disabled="true"])')
            ?.focus({ preventScroll: true });
      }}
    >
      <PopoverTrigger
        render={
          <button
            type="button"
            disabled={props.disabled}
            onPointerDown={(event) => event.preventDefault()}
            ref={triggerRef}
            data-chat-provider-model-picker="true"
            data-plus-unified-model-trigger="true"
            data-size={props.size}
            data-composer-shortcut={props.triggerShortcuts}
            aria-label={triggerAriaLabel}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap border-0 bg-transparent font-medium text-foreground outline-none transition-[background-color,color] duration-140 hover:bg-black/[0.06] hover:text-foreground active:bg-black/[0.095] data-popup-open:bg-black/[0.06] data-popup-open:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-64 dark:hover:bg-white/[0.095] dark:hover:text-foreground dark:active:bg-white/[0.14] dark:data-popup-open:bg-white/[0.095] dark:data-popup-open:text-foreground",
              "h-8 min-w-8 max-w-67 gap-1.5 rounded-lg px-2.75 text-(length:--plus-label-size) leading-4.5 @max-[426px]/composer-surface:min-w-7 @max-[426px]/composer-surface:gap-0.75 @max-[426px]/composer-surface:px-1",
              props.triggerClassName,
            )}
          />
        }
      >
        {fastActive && props.showSpeedTiers ? (
          <span
            aria-hidden="true"
            data-speed-tier={speedTierId}
            className="-me-px inline-flex shrink-0 items-center justify-center"
            style={{ color: speedTierTextColor(speedTierId) }}
          >
            <PlusFastBoltIcon tier={speedTierId} size={16} />
          </span>
        ) : null}
        {activeEntry ? (
          <ProviderInstanceIcon
            driverKind={activeEntry.driverKind}
            displayName={activeEntry.displayName}
            accentColor={activeEntry.accentColor}
            acpRegistryAgentId={activeEntry.acpRegistryAgentId}
            acpRegistryIconUrl={activeEntry.acpRegistryIconUrl}
            showBadge={activeShowBadge}
            badgeText={activeBadgeText}
            size="compact"
            className="h-4"
            iconClassName="size-4"
            indicatorBackground={props.instanceIndicatorBackground ?? "var(--contrast-input)"}
          />
        ) : null}
        <span
          data-chat-provider-model-picker-label="true"
          className="block min-w-0 truncate text-(length:--plus-label-size) leading-4.5"
        >
          {modelTitle}
        </span>
        {activeEffortLabel ? (
          <span
            data-composer-control-label
            data-plus-tier={effortTier}
            className="inline-flex shrink-0 items-center text-(length:--plus-label-size) leading-4.5 font-normal text-muted-foreground @max-[426px]/composer-surface:hidden"
          >
            <EffortLabel text={activeEffortLabel} />
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverPopup
        ref={popupRef}
        side="top"
        align="end"
        sideOffset={10}
        padding="none"
        initialFocus={popupRef}
        aria-label={isEffortView ? gt`Reasoning effort` : gt`Select model`}
        data-plus-unified-card={isEffortView ? "effort" : "models"}
        {...composerMenuProps}
      >
        <div className="w-[min(288px,calc(100vw-32px))] p-2.5 text-(length:--plus-label-size) leading-4.5">
          {isEffortView ? (
            <div key="effort" data-plus-tier={effortTier} className="flex flex-col gap-3.5 pb-0.5">
              <div className="flex items-start justify-between gap-1">
                {canShowSpeed ? (
                  <SharedTooltipTrigger
                    render={
                      <button
                        type="button"
                        disabled={props.disabled}
                        data-active={fastActive ? "true" : "false"}
                        data-speed-tier={speedTierId}
                        aria-label={gt`Speed`}
                        onClick={() => {
                          setBoltSeq((v) => v + 1);
                          cycleSpeedTier();
                        }}
                        style={{
                          color: fastActive ? speedTierTextColor(speedTierId) : undefined,
                        }}
                        className="inline-flex size-7.5 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.095] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    }
                    label={[
                      gt`Speed: ${{ speed: activeSpeedLabel }} (click to cycle)`,
                      activeSpeedTier?.description,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  >
                    <span key={boltSeq} data-e4-bolt-pop={boltSeq > 0}>
                      <PlusFastBoltIcon tier={speedTierId} size={18} />
                    </span>
                  </SharedTooltipTrigger>
                ) : (
                  <span aria-hidden="true" className="size-7.5 shrink-0" />
                )}

                <SharedTooltipTrigger
                  label={gt`Switch provider & model`}
                  render={
                    <button
                      type="button"
                      data-plus-switch-models="true"
                      onClick={() => setView("models")}
                      className="group flex min-w-29 max-w-42 cursor-pointer flex-col items-center justify-center gap-px rounded-lg px-3 pt-0.5 pb-1 outline-none transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.095] active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    />
                  }
                >
                  <span
                    data-plus-effort-heading="true"
                    className="max-w-full truncate text-base leading-5 font-semibold"
                  >
                    {activeEffortLabel || (hasSpeed ? gt`Speed` : gt`Select model`)}
                  </span>
                  <span className="inline-flex max-w-full items-center justify-center gap-0.5 text-xs leading-4 text-muted-foreground transition-colors group-hover:text-foreground">
                    <span className="truncate">{modelTitle}</span>
                    <ChevronRightIcon aria-hidden="true" className="size-3 shrink-0 opacity-70" />
                  </span>
                </SharedTooltipTrigger>

                <SharedTooltipTrigger
                  render={
                    <button
                      type="button"
                      disabled={
                        props.disabled || (!canShowSpeed && (!canShowSlider || effortLocked))
                      }
                      aria-label={gt`Reset to default`}
                      data-dirty={canReset}
                      onClick={() => {
                        setResetSeq((v) => v + 1);
                        handleReset();
                      }}
                      className="inline-flex size-7.5 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.095] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-35"
                    />
                  }
                  label={gt`Reset to default`}
                >
                  <span key={resetSeq} data-e4-reset-spin={resetSeq > 0}>
                    <PlusResetArcIcon size={18} />
                  </span>
                </SharedTooltipTrigger>
              </div>

              {ordinary.length >= 3 || persistent ? (
                <div data-e4-effort-warn-wrap="" data-open={maxEffort || locked}>
                  <span data-e4-effort-warn="">{gt`Uses quota faster`}</span>
                </div>
              ) : null}
              {canShowSlider ? (
                <EffortSlider
                  label={effortDescriptor?.label ?? gt`Reasoning effort`}
                  key={JSON.stringify([modelKey, ordinary.length, !!persistent])}
                  speedTier={canShowSpeed ? speedTierId : "standard"}
                  steps={ordinary}
                  index={ordinaryIndex}
                  persistent={persistent}
                  locked={locked}
                  disabled={props.disabled || effortLocked}
                  onSelectIndex={(next, lock) => {
                    const step = ordinary[next];
                    if (!step || effortLocked || props.disabled) return;
                    if (lock && persistent) setRestore({ model: modelKey, id: step.id });
                    commitEffortIndex(effortSteps.indexOf(lock && persistent ? persistent : step));
                  }}
                />
              ) : null}

              {effortLocked ? (
                <p className="px-2 text-xs leading-4 text-muted-foreground/80">
                  {m(ULTRATHINK_IN_BODY_NOTE)}
                </p>
              ) : null}

              {canShowSpeed ? (
                <div
                  role="radiogroup"
                  aria-label={speedSelect?.label ?? fastToggle?.label ?? gt`Speed`}
                  data-plus-speed-tiers="true"
                  className="mx-2 flex items-center gap-0.5 rounded-lg bg-black/[0.055] p-0.75 dark:bg-white/[0.08]"
                >
                  {speedTiers.map((tier) => {
                    const label = tier.label ?? fallbackSpeedLabels[tier.id];
                    const selectedStyle = tier.selected
                      ? speedTierSelectedStyle(tier.id)
                      : undefined;
                    const btn = (
                      <button
                        key={String(tier.value)}
                        type="button"
                        role="radio"
                        aria-checked={tier.selected}
                        data-checked={tier.selected ? "true" : "false"}
                        data-speed-tier={tier.id}
                        disabled={props.disabled}
                        style={selectedStyle}
                        className={SPEED_BTN_CLASS}
                        onClick={() => selectSpeedTier(tier)}
                      >
                        <PlusFastBoltIcon tier={tier.id} size={12} />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                    return tier.description ? (
                      <SharedTooltipTrigger
                        key={String(tier.value)}
                        render={btn}
                        label={tier.description}
                      />
                    ) : (
                      btn
                    );
                  })}
                </div>
              ) : null}

              {!props.showSpeedTiers && hasSpeed && props.traits ? (
                <ComposerSpeedControl traits={props.traits} />
              ) : null}
              {traitsReady && others.length > 0 ? (
                <ComposerOptionRows
                  traits={traitsReady}
                  others={others}
                  allTabStops
                  compactSelectId={COMPACT_SELECT_ID}
                />
              ) : null}
              {showUltracode && ultracodeToggle && traitsReady ? (
                <div
                  className="flex items-center gap-2 border-t border-border/70 px-2 pt-2"
                  data-plus-ultracode="true"
                >
                  <WorkflowIcon
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-muted-foreground"
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-xs font-medium text-foreground">
                      {ultracodeToggle.label}
                    </span>
                    <span className="text-2xs leading-3.5 text-muted-foreground">
                      <T>
                        Workflow mode on top of the speed tier. Uses more of your quota while on.
                      </T>
                    </span>
                  </span>
                  <Switch
                    size="sm"
                    checked={ultracodeToggle.currentValue === true}
                    disabled={props.disabled}
                    aria-label={ultracodeToggle.label}
                    onCheckedChange={(next) => traitsReady.changeBoolean(ultracodeToggle.id, next)}
                  />
                </div>
              ) : null}
            </div>
          ) : (
            <div key="models" data-plus-picker="" className="flex flex-col gap-2.5">
              <div className="flex min-h-6 items-center justify-between gap-2 px-2">
                <div className="flex items-center gap-1">
                  {showEffortView ? (
                    <SharedTooltipTrigger
                      label={gt`Back to effort`}
                      render={
                        <button
                          type="button"
                          aria-label={gt`Back`}
                          onClick={() => setView("effort")}
                          className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.095] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                        />
                      }
                    >
                      <ChevronLeftIcon aria-hidden="true" className="size-3 opacity-70" />
                    </SharedTooltipTrigger>
                  ) : null}
                  <span className="text-(length:--plus-label-size) font-semibold text-foreground">
                    {gt`Select model`}
                  </span>
                </div>
                {props.lockedProvider ? (
                  <span className="text-xs text-muted-foreground">{gt`Locked`}</span>
                ) : hasMoreHarnesses ? (
                  <button
                    type="button"
                    onClick={() => setHarnessesExpanded((value) => !value)}
                    className="inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.095] hover:text-foreground"
                  >
                    <span>
                      {harnessesExpanded
                        ? gt`Show less`
                        : gt`More +${{ count: orderedHarnesses.length - visibleHarnesses.length }}`}
                    </span>
                    {harnessesExpanded ? (
                      <ChevronUpIcon aria-hidden="true" className="size-3" />
                    ) : (
                      <ChevronDownIcon aria-hidden="true" className="size-3" />
                    )}
                  </button>
                ) : null}
              </div>

              <ModelQuota
                enabled={quotaEnabled && panelOpen && Boolean(viewedEntry)}
                environmentId={props.environmentId}
                providerInstanceId={effectiveViewedId}
                activeModel={null}
                providers={props.instanceEntries.map((entry) => entry.snapshot)}
                cwd={props.cwd}
              >
                {(quota, percentFor, lowestRemaining) => (
                  <>
                    {enabledEntries.length > 1 ? (
                      <div className="grid grid-cols-2 gap-1.5" data-plus-harness-grid="true">
                        {visibleHarnesses.map((entry) => {
                          const isViewed = entry.instanceId === effectiveViewedId;
                          const lockedOut = isLockedOut(entry);
                          const current = entry.instanceId === props.activeInstanceId;
                          const lowest = current ? null : lowestRemaining(entry.instanceId);
                          const tint =
                            normalizeProviderAccentColor(entry.accentColor) ??
                            (entry.driverKind === "codex"
                              ? "var(--plus-codex-tint)"
                              : entry.driverKind === "antigravity"
                                ? "var(--plus-antigravity-tint)"
                                : entry.driverKind === "claudeAgent"
                                  ? "var(--plus-claude-tint)"
                                  : "var(--plus-picker-accent)");

                          const entryShowBadge = shouldShowInstanceBadge(
                            entry,
                            props.instanceEntries,
                          );
                          const entryBadgeText = entryShowBadge
                            ? resolveProviderInstanceInitials(entry, props.instanceEntries)
                            : undefined;
                          return (
                            <button
                              key={entry.instanceId}
                              type="button"
                              disabled={props.disabled || lockedOut}
                              aria-pressed={isViewed}
                              data-selected={isViewed ? "true" : "false"}
                              aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
                              draggable={!props.disabled}
                              onDragStart={(event) => {
                                event.stopPropagation();
                                event.dataTransfer.effectAllowed = "move";
                                event.dataTransfer.setData(
                                  "application/x-t3e-provider",
                                  entry.instanceId,
                                );
                                setProviderDrag({ from: entry.instanceId, over: null });
                              }}
                              onDragOver={(event) => {
                                event.stopPropagation();
                                if (!providerDrag.from || providerDrag.from === entry.instanceId)
                                  return;
                                event.preventDefault();
                                if (providerDrag.over !== entry.instanceId) {
                                  setProviderDrag({
                                    from: providerDrag.from,
                                    over: entry.instanceId,
                                  });
                                }
                              }}
                              onDrop={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                if (providerDrag.from)
                                  moveProvider(providerDrag.from, entry.instanceId);
                                setProviderDrag({ from: null, over: null });
                              }}
                              onDragEnd={() => setProviderDrag({ from: null, over: null })}
                              onKeyDown={(event) => {
                                const delta =
                                  event.key === "ArrowLeft"
                                    ? -1
                                    : event.key === "ArrowRight"
                                      ? 1
                                      : 0;
                                if (!event.altKey || delta === 0) return;
                                event.preventDefault();
                                event.stopPropagation();
                                const neighbor =
                                  visibleHarnesses[visibleHarnesses.indexOf(entry) + delta];
                                if (neighbor) moveProvider(entry.instanceId, neighbor.instanceId);
                              }}
                              onClick={() => {
                                if (lockedOut) return;
                                setViewedInstanceId(entry.instanceId);
                                setSearchQuery("");
                              }}
                              style={
                                isViewed
                                  ? {
                                      backgroundColor: `color-mix(in srgb, ${tint} 14%, transparent)`,
                                      borderColor: `color-mix(in srgb, ${tint} 60%, transparent)`,
                                    }
                                  : undefined
                              }
                              className={cn(
                                "inline-flex h-11.5 min-w-0 w-full cursor-pointer items-center gap-2 rounded-lg border border-black/[0.06] bg-black/[0.02] dark:border-white/[0.07] dark:bg-white/[0.03] dark:hover:border-white/[0.14] ps-2 pe-1.5 text-(length:--plus-label-size) font-medium text-muted-foreground outline-none transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.095] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-45",
                                isViewed && "text-foreground",
                                providerDrag.from === entry.instanceId && "opacity-45",
                                providerDrag.over === entry.instanceId && "border-dashed",
                              )}
                            >
                              <ProviderInstanceIcon
                                driverKind={entry.driverKind}
                                displayName={entry.displayName}
                                accentColor={entry.accentColor}
                                acpRegistryAgentId={entry.acpRegistryAgentId}
                                acpRegistryIconUrl={entry.acpRegistryIconUrl}
                                showBadge={entryShowBadge}
                                badgeText={entryBadgeText}
                                size="compact"
                                className="h-4"
                                iconClassName="size-4"
                                indicatorBackground="var(--popover)"
                              />
                              <span className="flex min-w-0 flex-1 flex-col text-left">
                                <span className="truncate text-xs leading-4.25 text-foreground">
                                  {entry.displayName}
                                </span>
                                {current ? (
                                  <span className="inline-flex items-center gap-1 truncate text-2xs leading-3.5 font-semibold text-foreground">
                                    <span
                                      className="size-1.5 shrink-0 rounded-full"
                                      style={{ backgroundColor: tint }}
                                    />
                                    {gt({ context: "active model account" })`In use`}
                                  </span>
                                ) : lowest !== null ? (
                                  <span
                                    className={cn(
                                      "truncate text-2xs leading-3.5 font-normal tabular-nums",
                                      lowest < 15 ? "text-destructive" : "text-muted-foreground",
                                    )}
                                  >{gt({
                                    context: "lowest remaining quota",
                                  })`${{ lowest }}% left`}</span>
                                ) : null}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}

                    {quota}
                    {rawViewedModels.length > 6 ? (
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.currentTarget.value)}
                        aria-label={gt`Search models...`}
                        placeholder={gt`Search models...`}
                        className="h-8 w-full rounded-lg border border-black/10 bg-black/[0.025] px-2 text-(length:--plus-label-size) hover:border-black/16 focus:bg-background dark:border-white/11 dark:bg-white/[0.04] dark:hover:border-white/18 dark:focus:bg-white/[0.06] text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-(--plus-provider-border) focus-visible:ring-2 focus-visible:ring-(--plus-provider-selected) focus-visible:ring-inset"
                      />
                    ) : null}

                    <div
                      role="listbox"
                      aria-label={gt`Select model`}
                      className="flex max-h-60 flex-col gap-0.5 overflow-y-auto overscroll-contain"
                    >
                      {filteredModels.length > 0 ? (
                        filteredModels.map((candidate) => {
                          const percent = percentFor(candidate.slug);
                          const isSelected =
                            effectiveViewedId === props.activeInstanceId &&
                            (selectedModelObj?.slug === candidate.slug ||
                              props.model === candidate.slug);
                          const disabledReason =
                            props.getModelDisabledReason?.(effectiveViewedId, candidate.slug) ??
                            null;
                          return (
                            <button
                              key={`${effectiveViewedId}:${candidate.slug}`}
                              type="button"
                              role="option"
                              disabled={props.disabled || Boolean(disabledReason)}
                              aria-selected={isSelected}
                              onClick={(event) => {
                                if (props.disabled || disabledReason) return;
                                if (event.shiftKey && props.onAddModel && !isSelected) {
                                  props.onAddModel(effectiveViewedId, candidate.slug);
                                  return;
                                }
                                setViewedInstanceId(effectiveViewedId);
                                setSearchQuery("");
                                props.onSelectProviderModel(effectiveViewedId, candidate.slug, {
                                  focusComposer: false,
                                });
                                setView("effort");
                              }}
                              className={cn(
                                "flex h-8 w-full shrink-0 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-(length:--plus-label-size) leading-4.5 text-foreground outline-none transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.095] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-45",
                                isSelected && "font-medium",
                              )}
                            >
                              <span className="min-w-0 flex-1 truncate">
                                {candidate.name || candidate.slug}
                              </span>
                              {percent !== null ? (
                                <span
                                  className="shrink-0 text-xs text-muted-foreground tabular-nums"
                                  style={
                                    percent <= 20
                                      ? { color: quotaRingColor(percent, false), fontWeight: 500 }
                                      : undefined
                                  }
                                >
                                  {percent}%
                                </span>
                              ) : null}
                              {isSelected ? (
                                <CheckIcon
                                  data-e4-check=""
                                  aria-hidden="true"
                                  className="size-3.75 shrink-0 text-(--plus-picker-accent)"
                                />
                              ) : null}
                            </button>
                          );
                        })
                      ) : (
                        <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                          <T>No models match.</T>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </ModelQuota>
              {!showEffortView && traitsReady && others.length > 0 ? (
                <ComposerOptionRows
                  traits={traitsReady}
                  others={others}
                  allTabStops
                  compactSelectId={COMPACT_SELECT_ID}
                />
              ) : null}
              {rawViewedModels.length === 0 &&
              (props.onOpenProviderSetup || props.onAddProvider) ? (
                <div className="flex items-center justify-between gap-1 border-t border-border/70 pt-1.5">
                  {props.onOpenProviderSetup ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPanelOpen(false);
                        props.onOpenProviderSetup?.(effectiveViewedId);
                      }}
                      className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs text-muted-foreground outline-none transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.095] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <Settings2Icon aria-hidden="true" className="size-3.5" />
                      <span>
                        <T>Open provider setup</T>
                      </span>
                    </button>
                  ) : null}
                  {props.onAddProvider ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPanelOpen(false);
                        props.onAddProvider?.();
                      }}
                      className="ms-auto inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground outline-none transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.095] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <PlusIcon aria-hidden="true" className="size-3.5" />
                      <span>
                        <T>Add provider</T>
                      </span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </PopoverPopup>
    </Popover>
  );
}

function PlusUnifiedModelControlsWithTraits(
  props: PlusUnifiedModelControlsProps & { readonly traits: TraitsSelectionInput },
) {
  const traitsSelection = useTraitsSelection(props.traits);
  return <PlusUnifiedModelControlsView {...props} traitsSelection={traitsSelection} />;
}

export function PlusUnifiedModelControls(props: PlusUnifiedModelControlsProps) {
  if (props.traits) {
    return <PlusUnifiedModelControlsWithTraits {...props} traits={props.traits} />;
  }
  return <PlusUnifiedModelControlsView {...props} traitsSelection={null} />;
}

type ModelQuotaProps = PlusComposerQuotaRingProps & {
  children: (
    summary: ReactNode,
    percentFor: (slug: string) => number | null,
    lowestRemaining: (id: ProviderInstanceId) => number | null,
  ) => ReactNode;
};

function ModelQuota(props: ModelQuotaProps & { enabled: boolean }) {
  return props.enabled ? (
    <ModelQuotaContent {...props} />
  ) : (
    props.children(
      null,
      () => null,
      () => null,
    )
  );
}

function ModelQuotaContent(props: ModelQuotaProps) {
  const gt = useGT();
  const { paired, windows, unavailable, fallbackTitle, lowestRemaining } = useComposerQuota(props);
  const labels = { session: gt`Session`, short: gt`Short`, long: gt`Long` };
  const provider = props.providers.find(
    (entry) => entry.instanceId === props.providerInstanceId,
  )?.displayName;
  return props.children(
    <div
      data-plus-provider-quota
      className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-black/[0.06] bg-black/[0.035] px-2 py-1.5 text-xs leading-4 tabular-nums dark:border-white/[0.08] dark:bg-white/[0.045]"
    >
      {paired.length ? (
        paired.map((pool) => (
          <span key={pool.key} className="inline-flex min-w-0 items-center gap-1">
            {paired.length > 1 || provider || pool.kind !== "dual" ? (
              <span className="truncate text-muted-foreground">
                {paired.length > 1 ? pool.title : provider || pool.title}
              </span>
            ) : null}
            {pairedPoolWindows(pool).map((win, i) => {
              const pct = remainingPercent(win);
              const color = quotaRingColor(pct, i > 0);
              const tag = pool.kind === "dual" ? formatQuotaWindowShortTag(win, labels) : "";
              return (
                <span key={win.id} className="inline-flex items-center gap-1">
                  {i > 0 ? <span className="text-muted-foreground">/</span> : null}
                  <span
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span
                    className={i > 0 ? "text-muted-foreground" : "font-medium"}
                    style={pct <= 20 ? { color } : undefined}
                  >
                    {tag ? tag + " " : ""}
                    {pct}%
                  </span>
                </span>
              );
            })}
          </span>
        ))
      ) : (
        <span className="truncate text-muted-foreground">
          {unavailable ||
            (provider
              ? gt`No quota stats for ${{ provider }}`
              : gt`Usage limits are unavailable for this provider`)}
        </span>
      )}
    </div>,
    (slug) => {
      const pool = selectPrimaryQuotaForModel(windows, slug, fallbackTitle);
      return pool ? remainingPercent(pool.kind === "dual" ? pool.shortWindow : pool.window) : null;
    },
    lowestRemaining,
  );
}
