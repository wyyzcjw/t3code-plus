// E4 composer controls adapted from t3code-enhancer (`usage-rings-ui.mjs`)
// as source components; all state stays in upstream runtime mode / traits.
import { isReasoningControl } from "@t3tools/client-runtime/model-traits";
import type { EnvironmentId, RuntimeMode } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { ChevronUpIcon, TriangleAlertIcon, WorkflowIcon, ZapIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import { Button } from "../../components/ui/button";
import { Menu, MenuPopup, MenuTrigger } from "../../components/ui/menu";
import { Switch } from "../../components/ui/switch";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { ComposerControl, ComposerControlIcon } from "../../components/chat/ComposerControl";
import {
  ComposerPermissionsSection,
  type RuntimeModeOption,
} from "../../components/chat/ComposerFooterControls";
import {
  composerFloatingLayerProps,
  focusCheckedPermission,
  focusRequestedPermission,
  useComposerMenuProps,
} from "../../components/chat/composerEventScope";
import { useTraitsSelection, type TraitsSelectionInput } from "../../components/chat/TraitsPicker";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { cn } from "../../lib/utils";
import { isPlusEnabled } from "../registry";
import {
  buildEffortSliderSteps,
  buildSpeedTiers,
  effortSliderIndex,
  effortStepAtIndex,
  permissionTone,
  requiresPermissionConfirmation,
  resolvePermissionNotice,
  shouldShowUltracode,
  type SpeedTierId,
} from "./composer.logic";

export interface PlusComposerSwitches {
  readonly enhanced: boolean;
  readonly plusMenu: boolean;
  readonly persistentPermissions: boolean;
  readonly thinkingSlider: boolean;
  readonly speedTiers: boolean;
  readonly ultracode: boolean;
}

/** Switches live in the environment's `settings.plus`, same record the settings page writes. */
export function usePlusComposerSwitches(environmentId: EnvironmentId): PlusComposerSwitches {
  const enhanced = useEnvironmentSettings(environmentId, (settings) =>
    isPlusEnabled(settings.plus, "plus.composer.enhanced"),
  );
  const plusMenu = useEnvironmentSettings(environmentId, (settings) =>
    isPlusEnabled(settings.plus, "plus.composer.plusMenu"),
  );
  const persistentPermissions = useEnvironmentSettings(environmentId, (settings) =>
    isPlusEnabled(settings.plus, "plus.composer.persistentPermissions"),
  );
  const thinkingSlider = useEnvironmentSettings(environmentId, (settings) =>
    isPlusEnabled(settings.plus, "plus.composer.thinkingSlider"),
  );
  const speedTiers = useEnvironmentSettings(environmentId, (settings) =>
    isPlusEnabled(settings.plus, "plus.composer.speedTiers"),
  );
  const ultracode = useEnvironmentSettings(environmentId, (settings) =>
    isPlusEnabled(settings.plus, "plus.composer.ultracode"),
  );
  return { enhanced, plusMenu, persistentPermissions, thinkingSlider, speedTiers, ultracode };
}

/** Escalating into a high-permission mode asks once; everything else applies at once. */
function usePermissionChange(input: {
  readonly runtimeMode: RuntimeMode;
  readonly runtimeModeOptions: ReadonlyArray<RuntimeModeOption>;
  readonly onRuntimeModeChange: (mode: RuntimeMode) => void;
}): {
  readonly requestChange: (mode: RuntimeMode) => void;
  readonly confirmDialog: ReactNode;
} {
  const gt = useGT();
  const [pendingMode, setPendingMode] = useState<RuntimeMode | null>(null);
  const pendingOption = input.runtimeModeOptions.find((option) => option.mode === pendingMode);
  return {
    requestChange: (mode) => {
      if (requiresPermissionConfirmation(input.runtimeMode, mode)) {
        setPendingMode(mode);
      } else {
        input.onRuntimeModeChange(mode);
      }
    },
    confirmDialog: (
      <AlertDialog
        open={pendingMode !== null}
        onOpenChange={(open) => {
          if (!open) setPendingMode(null);
        }}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingOption
                ? gt`Switch to ${{ mode: pendingOption.label }}?`
                : gt`Switch permissions?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingOption?.description}{" "}
              <T>The agent will act without asking first. You can switch back at any time.</T>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button type="button" variant="outline" />}>
              <T>Cancel</T>
            </AlertDialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (pendingMode) input.onRuntimeModeChange(pendingMode);
                setPendingMode(null);
              }}
            >
              <T>Switch</T>
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    ),
  };
}

function toneColor(mode: RuntimeMode): string | undefined {
  const tone = permissionTone(mode);
  if (tone === "danger") return "var(--plus-color-danger)";
  if (tone === "warning") return "var(--plus-color-warning)";
  return undefined;
}

/**
 * Permission level resident in the composer row: always named (icon-only
 * below 900px so the input is never squeezed), warning-coloured at high
 * levels, and explicit when a new draft's high level comes from the
 * user's default rather than a choice in this thread.
 */
export function PlusResidentPermissions(props: {
  readonly runtimeMode: RuntimeMode;
  readonly defaultRuntimeMode: RuntimeMode | undefined;
  readonly isDraft: boolean;
  readonly runtimeModeOptions: ReadonlyArray<RuntimeModeOption>;
  readonly size: "sm" | "xs";
  readonly hidden: boolean;
  readonly onRuntimeModeChange: (mode: RuntimeMode) => void;
}) {
  const gt = useGT();
  const composerFloatingLayerPropsWithFocus = useComposerMenuProps();
  const [open, setOpen] = useState(false);
  const chipRef = useRef<HTMLButtonElement>(null);
  const compact = useMediaQuery("(max-width: 899px)");
  const { requestChange, confirmDialog } = usePermissionChange(props);
  const option =
    props.runtimeModeOptions.find((candidate) => candidate.mode === props.runtimeMode) ??
    props.runtimeModeOptions[0];
  if (!option) return null;
  const notice = resolvePermissionNotice({
    mode: props.runtimeMode,
    defaultMode: props.defaultRuntimeMode,
    isDraft: props.isDraft,
  });
  const color = toneColor(props.runtimeMode);
  const tooltip =
    notice === "high-from-default"
      ? gt`Permissions: ${{ mode: option.label }} (your default for new threads). ${{ description: option.description }}`
      : gt`Permissions: ${{ mode: option.label }}. ${{ description: option.description }}`;
  return (
    <>
      <Menu
        open={open && !props.hidden}
        onOpenChange={setOpen}
        onOpenChangeComplete={(isOpen) => focusRequestedPermission(isOpen, chipRef.current)}
      >
        <SharedTooltipTrigger
          render={
            <MenuTrigger
              render={
                <ComposerControl
                  ref={chipRef}
                  data-composer-shortcut="composer.mode"
                  data-plus-resident-permissions="true"
                  size={props.size}
                  className="ps-1.5"
                  style={color ? { color } : undefined}
                  aria-label={gt`Permissions: ${{ mode: option.label }}`}
                />
              }
            />
          }
          label={tooltip}
        >
          <ComposerControlIcon icon={option.icon} size={props.size} className="text-current" />
          <span data-composer-control-label className={compact ? "sr-only" : undefined}>
            {option.label}
          </span>
          {notice === "high-from-default" && !compact ? (
            <TriangleAlertIcon aria-hidden="true" className="size-3" data-composer-control-icon />
          ) : null}
        </SharedTooltipTrigger>
        <MenuPopup align="start" {...composerFloatingLayerPropsWithFocus}>
          <ComposerPermissionsSection
            runtimeMode={props.runtimeMode}
            runtimeModeOptions={props.runtimeModeOptions}
            onRuntimeModeChange={requestChange}
          />
        </MenuPopup>
      </Menu>
      {confirmDialog}
    </>
  );
}

/** Slider over the model's actual reasoning levels, with text labels. */
export function PlusEffortSlider(props: {
  readonly traits: TraitsSelectionInput;
  readonly disabled: boolean;
}) {
  const gt = useGT();
  const traits = useTraitsSelection(props.traits);
  const descriptor =
    traits.selectDescriptors.find((candidate) => isReasoningControl(candidate)) ?? null;
  if (traits.modelIsUnavailable || !descriptor) return null;
  const steps = buildEffortSliderSteps({
    options: descriptor.options,
    promptInjectedValues: descriptor.promptInjectedValues,
  });
  if (steps.filter((step) => !step.disabled).length < 2) return null;
  const currentId = traits.selectValue(descriptor);
  const index = effortSliderIndex(steps, currentId);
  const current = steps[index];
  const locked =
    descriptor.id === traits.primarySelectDescriptor?.id && traits.ultrathinkInBodyText;
  const disabled = props.disabled || locked;
  return (
    <div
      className="shrink-0 border-b border-border/70 px-3 pt-2.5 pb-2"
      data-plus-effort-slider="true"
    >
      <div className="flex items-center justify-between gap-2 pb-1">
        <span className="font-medium text-muted-foreground text-xs">{descriptor.label}</span>
        <span className="text-foreground text-xs" aria-hidden="true">
          {current?.label}
          {current?.isDefault ? (
            <span className="text-muted-foreground"> · {gt`Default`}</span>
          ) : null}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={steps.length - 1}
        step={1}
        value={index}
        disabled={disabled}
        aria-label={descriptor.label}
        aria-valuetext={current?.label}
        className="h-7 w-full cursor-pointer accent-(--plus-color-accent) disabled:cursor-not-allowed disabled:opacity-50"
        onChange={(event) => {
          const nextIndex = Number(event.currentTarget.value);
          const step = effortStepAtIndex(steps, nextIndex, nextIndex >= index ? 1 : -1);
          if (step && step.id !== currentId) traits.changeSelect(descriptor, step.id);
        }}
      />
      <div className="flex justify-between gap-1" aria-hidden="true">
        {steps.map((step) => (
          <span
            key={step.id}
            className={cn(
              "min-w-0 flex-1 truncate text-center text-3xs leading-3",
              step.id === current?.id ? "text-foreground" : "text-muted-foreground/70",
              step.disabled && "line-through opacity-60",
            )}
          >
            {step.label}
          </span>
        ))}
      </div>
      {locked ? (
        <p className="pt-1 text-muted-foreground/80 text-xs">
          <T>Your prompt contains "ultrathink" in the text. Remove it to change this option.</T>
        </p>
      ) : null}
    </div>
  );
}

const SEGMENT_CLASS =
  "flex h-7 flex-1 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-40 data-[checked=true]:bg-input/72 data-[checked=true]:text-foreground";

/**
 * Model-picker footer: speed tiers as one segmented control, Ultracode as
 * a separate workflow switch below it (not a fourth tier) with its quota
 * cost stated, permissions on the right with the same confirmation rule
 * as the resident chip.
 */
export function PlusPickerFooter(props: {
  readonly traits: TraitsSelectionInput | null;
  readonly runtimeMode: RuntimeMode;
  readonly runtimeModeOptions: ReadonlyArray<RuntimeModeOption>;
  readonly onRuntimeModeChange: (mode: RuntimeMode) => void;
  readonly ultracodeSubSwitchEnabled: boolean;
  readonly showSpeedTiers: boolean;
  readonly disabled: boolean;
}) {
  const gt = useGT();
  const { requestChange, confirmDialog } = usePermissionChange(props);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const permissionsTriggerRef = useRef<HTMLButtonElement>(null);
  const currentPermission = props.runtimeModeOptions.find(
    (option) => option.mode === props.runtimeMode,
  );
  const PermissionIcon = currentPermission?.icon;
  const permissionColor = toneColor(props.runtimeMode);
  return (
    <div className="border-t border-border/70 bg-muted/40 px-3 py-2" data-plus-picker-footer="true">
      <div className="flex flex-wrap items-center gap-2">
        {props.traits ? <PlusSpeedSegment traits={props.traits} disabled={props.disabled} /> : null}
        {currentPermission && PermissionIcon ? (
          <Menu
            open={permissionsOpen}
            onOpenChange={setPermissionsOpen}
            onOpenChangeComplete={(open) => {
              if (open) focusCheckedPermission(permissionsTriggerRef.current);
            }}
          >
            <MenuTrigger
              render={
                <button
                  ref={permissionsTriggerRef}
                  type="button"
                  data-composer-permissions-trigger
                  aria-label={gt`Permissions: ${{ mode: currentPermission.label }}`}
                  style={permissionColor ? { color: permissionColor } : undefined}
                  className="ms-auto flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-muted-foreground text-xs outline-none hover:bg-foreground/[0.09] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-foreground/[0.09]"
                />
              }
            >
              <PermissionIcon aria-hidden="true" className="size-3.5" />
              {currentPermission.label}
              <ChevronUpIcon aria-hidden="true" className="size-3" />
            </MenuTrigger>
            <MenuPopup side="top" align="end" {...composerFloatingLayerProps}>
              <ComposerPermissionsSection
                runtimeMode={props.runtimeMode}
                runtimeModeOptions={props.runtimeModeOptions}
                onRuntimeModeChange={requestChange}
              />
            </MenuPopup>
          </Menu>
        ) : null}
      </div>
      {props.traits ? (
        <PlusUltracodeRow
          traits={props.traits}
          subSwitchEnabled={props.ultracodeSubSwitchEnabled}
          disabled={props.disabled}
        />
      ) : null}
      {confirmDialog}
    </div>
  );
}

function PlusSpeedSegment(props: {
  readonly traits: TraitsSelectionInput;
  readonly disabled: boolean;
}) {
  const gt = useGT();
  const traits = useTraitsSelection(props.traits);
  const speedSelect =
    traits.selectDescriptors.find((descriptor) => descriptor.id === "serviceTier") ?? null;
  const fastToggle =
    traits.booleanDescriptors.find((descriptor) => descriptor.id === "fastMode") ?? null;
  const tiers = traits.modelIsUnavailable
    ? null
    : buildSpeedTiers({
        ...(speedSelect
          ? {
              serviceTierOptions: speedSelect.options,
              serviceTierValue: traits.selectValue(speedSelect),
            }
          : {}),
        ...(fastToggle ? { fastModeValue: fastToggle.currentValue === true } : {}),
      });
  if (!tiers) return null;
  const labels: Readonly<Record<SpeedTierId, string>> = {
    standard: gt({ context: "response speed" })`Standard`,
    fast: gt({ context: "response speed" })`Fast`,
    ultrafast: gt({ context: "response speed" })`Ultrafast`,
  };
  return (
    <div
      role="radiogroup"
      aria-label={speedSelect?.label ?? fastToggle?.label ?? gt`Speed`}
      className="flex min-w-56 flex-1 rounded-lg bg-input/40 p-0.5"
      data-plus-speed-tiers="true"
    >
      {tiers.map((tier) => (
        <button
          key={tier.id}
          type="button"
          role="radio"
          aria-checked={tier.selected}
          data-checked={tier.selected}
          disabled={props.disabled || !tier.supported}
          aria-label={
            tier.supported
              ? labels[tier.id]
              : gt`${{ tier: labels[tier.id] }} (not supported by this model)`
          }
          className={SEGMENT_CLASS}
          onClick={() => {
            if (speedSelect && typeof tier.value === "string") {
              traits.changeSelect(speedSelect, tier.value);
            } else if (fastToggle && typeof tier.value === "boolean") {
              traits.changeBoolean(fastToggle.id, tier.value);
            }
          }}
        >
          {tier.id === "fast" ? (
            <ZapIcon aria-hidden="true" className="size-3 fill-current" />
          ) : tier.id === "ultrafast" ? (
            <>
              <ZapIcon aria-hidden="true" className="-me-2 size-3 fill-current" />
              <ZapIcon aria-hidden="true" className="size-3 fill-current" />
            </>
          ) : null}
          {labels[tier.id]}
        </button>
      ))}
    </div>
  );
}

function PlusUltracodeRow(props: {
  readonly traits: TraitsSelectionInput;
  readonly subSwitchEnabled: boolean;
  readonly disabled: boolean;
}) {
  const traits = useTraitsSelection(props.traits);
  const toggle =
    traits.booleanDescriptors.find((descriptor) => descriptor.id === "ultracode") ?? null;
  if (!toggle || traits.modelIsUnavailable) return null;
  const on = toggle.currentValue === true;
  if (
    !shouldShowUltracode({
      supported: true,
      subSwitchEnabled: props.subSwitchEnabled,
      currentlyOn: on,
    })
  ) {
    return null;
  }
  return (
    <div
      className="mt-2 flex items-center gap-2 border-t border-border/60 pt-2"
      data-plus-ultracode="true"
    >
      <WorkflowIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-foreground text-xs">{toggle.label}</span>
        <span className="text-muted-foreground text-2xs leading-3.5">
          <T>Workflow mode on top of the speed tier. Uses more of your quota while on.</T>
        </span>
      </span>
      <Switch
        size="sm"
        checked={on}
        disabled={props.disabled}
        aria-label={toggle.label}
        onCheckedChange={(next) => traits.changeBoolean(toggle.id, next)}
      />
    </div>
  );
}
