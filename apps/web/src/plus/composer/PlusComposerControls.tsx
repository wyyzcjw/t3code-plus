// E4 composer controls adapted from t3code-enhancer (`usage-rings-ui.mjs`)
// as source components; all state stays in upstream runtime mode / traits.

import type { EnvironmentId, RuntimeMode } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { CheckIcon, ChevronUpIcon, TriangleAlertIcon, WorkflowIcon } from "lucide-react";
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
import { Popover, PopoverPopup, PopoverTrigger } from "../../components/ui/popover";
import { Switch } from "../../components/ui/switch";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { ComposerSpeedControl } from "../../components/chat/ComposerModelEffort";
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
import { cn } from "../../lib/utils";
import { isPlusEnabled } from "../registry";
import {
  buildSpeedTiers,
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
 * Permission level resident in the composer footer left slot (1:1 with
 * t3code-enhancer's `T3ComposerPermissionsBtn`): 30px rounded pill, amber
 * warning tone at full-access, 288px popover card with descriptions and
 * escalation confirmation, and icon-only collapse below 426px composer width.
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
  const { requestChange, confirmDialog } = usePermissionChange(props);
  const option =
    props.runtimeModeOptions.find((candidate) => candidate.mode === props.runtimeMode) ??
    props.runtimeModeOptions[0];
  if (!option) return null;
  const OptionIcon = option.icon;
  const isFullAccess = option.mode === "full-access";
  const notice = resolvePermissionNotice({
    mode: props.runtimeMode,
    defaultMode: props.defaultRuntimeMode,
    isDraft: props.isDraft,
  });
  const tooltip =
    notice === "high-from-default"
      ? gt`Permissions: ${{ mode: option.label }} (your default for new threads). ${{ description: option.description }}`
      : gt`Permissions: ${{ mode: option.label }}. ${{ description: option.description }}`;
  return (
    <>
      <Popover
        open={open && !props.hidden}
        onOpenChange={setOpen}
        onOpenChangeComplete={(isOpen) => focusRequestedPermission(isOpen, chipRef.current)}
      >
        <SharedTooltipTrigger
          render={
            <PopoverTrigger
              render={
                <button
                  ref={chipRef}
                  type="button"
                  onPointerDown={(event) => event.preventDefault()}
                  data-composer-shortcut="composer.mode"
                  data-composer-permissions-trigger=""
                  data-plus-resident-permissions="true"
                  data-full-access={isFullAccess ? "true" : "false"}
                  aria-label={gt`Permissions: ${{ mode: option.label }}`}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1.25 rounded-full px-2.5 text-sm leading-4.5 font-normal outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset @max-[426px]/composer-surface:gap-1 @max-[426px]/composer-surface:px-1.5",
                    props.size === "xs" ? "h-7" : "h-[30px]",
                    isFullAccess
                      ? "text-(--plus-perm-full-fg) hover:bg-(--plus-perm-full-hover-bg) data-popup-open:bg-(--plus-perm-full-hover-bg)"
                      : "text-muted-foreground hover:bg-foreground/[0.055] hover:text-foreground data-popup-open:bg-foreground/[0.055] data-popup-open:text-foreground dark:hover:bg-white/[0.09] dark:data-popup-open:bg-white/[0.09]",
                  )}
                />
              }
            />
          }
          label={tooltip}
        >
          <OptionIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span
            data-composer-control-label
            className="truncate leading-none @max-[426px]/composer-surface:hidden"
          >
            {option.label}
          </span>
          {notice === "high-from-default" ? (
            <TriangleAlertIcon
              aria-hidden="true"
              className="size-3 shrink-0 @max-[426px]/composer-surface:hidden"
              data-composer-control-icon
            />
          ) : null}
        </SharedTooltipTrigger>
        <PopoverPopup
          side="top"
          align="start"
          sideOffset={10}
          padding="none"
          initialFocus={false}
          aria-label={gt`Permissions`}
          {...composerFloatingLayerPropsWithFocus}
        >
          <div className="flex w-72 max-w-[calc(100vw-32px)] flex-col gap-0.5 p-2 text-sm leading-4.5">
            <div className="min-h-6 px-2 py-0.75 text-sm leading-4.5 font-semibold text-foreground">
              {gt`How should actions be approved?`}
            </div>
            {props.runtimeModeOptions.map((candidate) => {
              const CandidateIcon = candidate.icon;
              const isSelected = candidate.mode === option.mode;
              const isDanger = candidate.mode === "full-access";
              const isDisabled = candidate.disabledReason !== undefined;
              return (
                <button
                  key={candidate.mode}
                  type="button"
                  disabled={isDisabled}
                  aria-pressed={isSelected}
                  data-danger={isDanger ? "true" : "false"}
                  data-selected={isSelected ? "true" : "false"}
                  onClick={() => {
                    if (isDisabled) return;
                    if (candidate.mode !== props.runtimeMode) {
                      requestChange(candidate.mode);
                    }
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left outline-none transition-colors hover:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-45 dark:hover:bg-white/[0.08]",
                    isDanger && "text-(--plus-perm-full-fg)",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-[18px] shrink-0 items-center justify-center opacity-85",
                      isDanger ? "text-(--plus-perm-full-fg)" : "text-foreground",
                    )}
                  >
                    <CandidateIcon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span
                      className={cn(
                        "text-sm leading-4.5 font-medium",
                        isDanger ? "text-(--plus-perm-full-fg)" : "text-foreground",
                      )}
                    >
                      {candidate.label}
                    </span>
                    <span
                      className={cn(
                        "text-xs leading-4",
                        isDanger ? "text-(--plus-perm-full-fg)/85" : "text-muted-foreground",
                      )}
                    >
                      {candidate.disabledReason ?? candidate.description}
                    </span>
                  </span>
                  {isSelected ? (
                    <CheckIcon
                      aria-hidden="true"
                      className={cn(
                        "size-[15px] shrink-0",
                        isDanger ? "text-(--plus-perm-full-fg)" : "text-foreground",
                      )}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </PopoverPopup>
      </Popover>
      {confirmDialog}
    </>
  );
}
const BOLT_PATH =
  "M11.1 1.9a.72.72 0 0 1 1.32.49l-.7 5.51h3.68a.72.72 0 0 1 .56 1.18l-7.06 9.02a.72.72 0 0 1-1.32-.49l.7-5.51H4.6a.72.72 0 0 1-.56-1.18L11.1 1.9Z";

export function PlusFastBoltIcon(props: { readonly tier: SpeedTierId; readonly size?: number }) {
  const size = props.size ?? 16;
  if (props.tier === "ultrafast") {
    const width = Math.round(size * 1.15);
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 23 20"
        width={width}
        height={size}
        fill="currentColor"
        stroke="none"
        aria-hidden="true"
        data-bolt-tier="ultrafast"
        className="shrink-0"
        style={{ width: `${width}px`, height: `${size}px` }}
      >
        <path d={BOLT_PATH} transform="translate(6.6 0.2) scale(0.86)" opacity={0.52} />
        <path d={BOLT_PATH} transform="translate(-1.6 1.8) scale(0.86)" />
      </svg>
    );
  }
  const isFast = props.tier === "fast";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill={isFast ? "currentColor" : "none"}
      stroke={isFast ? "none" : "currentColor"}
      strokeWidth={isFast ? 0 : 1.5}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      data-bolt-tier={props.tier}
      className="shrink-0"
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <path d={BOLT_PATH} />
    </svg>
  );
}

const SEGMENT_CLASS =
  "flex h-6.5 flex-1 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-muted-foreground text-xs font-medium whitespace-nowrap outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-40 data-[checked=true]:bg-background data-[checked=true]:text-foreground data-[checked=true]:shadow-xs dark:data-[checked=true]:bg-white/14";

/**
 * Model-picker footer: speed tiers as one segmented control (respecting the
 * speedTiers switch), Ultracode as a separate workflow switch below it with
 * its quota cost stated, permissions on the right with the same confirmation
 * rule as the resident chip.
 */
export function PlusPickerFooter(props: {
  readonly traits: TraitsSelectionInput | null;
  readonly runtimeMode: RuntimeMode;
  readonly runtimeModeOptions: ReadonlyArray<RuntimeModeOption>;
  readonly onRuntimeModeChange: (mode: RuntimeMode) => void;
  readonly ultracodeSubSwitchEnabled: boolean;
  readonly showSpeedTiers: boolean;
  readonly inlineSpeed?: boolean;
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
    <div
      className={
        props.inlineSpeed
          ? "border-t border-border/35 bg-accent/45 px-2.5 py-1 dark:bg-foreground/4"
          : "border-t border-border/70 bg-muted/40 px-3 py-2"
      }
      data-plus-picker-footer="true"
    >
      <div className="flex flex-wrap items-center gap-2">
        {props.traits && !props.inlineSpeed ? (
          props.showSpeedTiers ? (
            <PlusSpeedSegment traits={props.traits} disabled={props.disabled} />
          ) : (
            <ComposerSpeedControl traits={props.traits} />
          )
        ) : null}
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

function speedTierSelectedStyle(tier: SpeedTierId):
  | {
      readonly color: string;
      readonly backgroundColor: string;
    }
  | undefined {
  if (tier === "fast") {
    return { color: "var(--plus-speed-fast-fg)", backgroundColor: "var(--plus-speed-fast-bg)" };
  }
  if (tier === "ultrafast") {
    return {
      color: "var(--plus-speed-ultrafast-pill-fg)",
      backgroundColor: "var(--plus-speed-ultrafast-bg)",
    };
  }
  return undefined;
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
  const fallbackLabels: Readonly<Record<SpeedTierId, string>> = {
    standard: gt({ context: "response speed" })`Standard`,
    fast: gt({ context: "response speed" })`Fast`,
    ultrafast: gt({ context: "response speed" })`Ultrafast`,
  };
  return (
    <div
      role="radiogroup"
      aria-label={speedSelect?.label ?? fastToggle?.label ?? gt`Speed`}
      className="flex items-center gap-0.5 rounded-lg bg-input/45 p-0.5"
      data-plus-speed-tiers="true"
    >
      {tiers.map((tier) => {
        const label = tier.label ?? fallbackLabels[tier.id];
        const selectedStyle = tier.selected ? speedTierSelectedStyle(tier.id) : undefined;
        const button = (
          <button
            key={String(tier.value)}
            type="button"
            role="radio"
            aria-checked={tier.selected}
            data-checked={tier.selected}
            data-speed-tier={tier.id}
            disabled={props.disabled}
            style={selectedStyle}
            className={SEGMENT_CLASS}
            onClick={() => {
              if (speedSelect && typeof tier.value === "string") {
                traits.changeSelect(speedSelect, tier.value);
              } else if (fastToggle && typeof tier.value === "boolean") {
                traits.changeBoolean(fastToggle.id, tier.value);
              }
            }}
          >
            <PlusFastBoltIcon tier={tier.id} size={12} />
            <span>{label}</span>
          </button>
        );
        return tier.description ? (
          <SharedTooltipTrigger key={String(tier.value)} render={button} label={tier.description} />
        ) : (
          button
        );
      })}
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
