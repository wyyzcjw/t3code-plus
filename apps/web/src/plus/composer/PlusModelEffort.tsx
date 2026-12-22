import styles from "./modelPicker.module.css";

import { ComposerSpeedControl } from "~/components/chat/ComposerModelEffort";
import {
  isReasoningControl,
  selectableProviderOptionChoices,
  serviceTierSpeed,
} from "@t3tools/client-runtime/model-traits";
import type { ProviderOptionDescriptor } from "@t3tools/contracts";

import { T, useGT, useMessages } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "~/components/ui/menu";
import { Switch } from "~/components/ui/switch";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";

import { composerFloatingLayerProps } from "~/components/chat/composerEventScope";
import { FastBolt } from "~/components/chat/EffortGlyph";
import {
  type TraitsSelectionInput,
  ULTRATHINK_IN_BODY_NOTE,
  useTraitsSelection,
} from "~/components/chat/TraitsPicker";

type SelectDescriptor = Extract<ProviderOptionDescriptor, { type: "select" }>;
type BooleanDescriptor = Extract<ProviderOptionDescriptor, { type: "boolean" }>;

function splitSpeed(
  selects: ReadonlyArray<SelectDescriptor>,
  toggles: ReadonlyArray<BooleanDescriptor>,
) {
  const speedSelect = selects.find((descriptor) => descriptor.id === "serviceTier") ?? null;
  const fastToggle = toggles.find((descriptor) => descriptor.id === "fastMode") ?? null;
  const ultracodeToggle = toggles.find((descriptor) => descriptor.id === "ultracode") ?? null;
  return {
    speedSelect,
    fastToggle,
    ultracodeToggle,
    columnSelects: selects.filter((descriptor) => descriptor !== speedSelect),
    columnToggles: toggles.filter(
      (descriptor) => descriptor !== fastToggle && descriptor !== ultracodeToggle,
    ),
  };
}

type ColumnControl =
  | { kind: "select"; descriptor: SelectDescriptor }
  | { kind: "boolean"; descriptor: BooleanDescriptor };

function columnControls(
  selects: ReadonlyArray<SelectDescriptor>,
  toggles: ReadonlyArray<BooleanDescriptor>,
) {
  const { columnSelects, columnToggles } = splitSpeed(selects, toggles);
  const controls: ReadonlyArray<ColumnControl> = [
    ...columnSelects.map((descriptor) => ({ kind: "select" as const, descriptor })),
    ...columnToggles.map((descriptor) => ({ kind: "boolean" as const, descriptor })),
  ];
  const effort = controls.find((control) => isReasoningControl(control.descriptor)) ?? null;
  return { effort, others: controls.filter((control) => control !== effort) };
}

type PowerTier = "neutral" | "cobalt" | "prism";
type StarfieldDensity = "low" | "med" | "high" | "max";

const PRISM_LEVEL_IDS = new Set(["max", "ultra", "ultracode", "ultrathink"]);
const COBALT_LEVEL_IDS = new Set(["high", "xhigh", "extra_high", "extra-high", "extrahigh"]);
const LOW_LEVEL_IDS = new Set(["none", "off", "minimal", "low"]);

function resolvePowerVisuals(input: {
  selectedId: string | undefined;
  selectedIndex: number;
  count: number;
}): {
  tier: PowerTier;
  density: StarfieldDensity;
  percent: number;
} {
  const normalizedId = input.selectedId?.toLowerCase() ?? "";
  const safeCount = Math.max(input.count, 1);
  const ratio =
    safeCount <= 1 ? 1 : Math.max(0, Math.min(1, input.selectedIndex / (safeCount - 1)));
  const percent = ratio * 100;

  if (
    PRISM_LEVEL_IDS.has(normalizedId) ||
    (safeCount >= 4 && input.selectedIndex === safeCount - 1 && !COBALT_LEVEL_IDS.has(normalizedId))
  ) {
    return { tier: "prism", density: "max", percent };
  }
  if (COBALT_LEVEL_IDS.has(normalizedId) || ratio >= 0.65) {
    return { tier: "cobalt", density: "high", percent };
  }
  if (LOW_LEVEL_IDS.has(normalizedId) || ratio <= 0.25) {
    return { tier: "neutral", density: "low", percent };
  }
  return { tier: "neutral", density: "med", percent };
}

/**
 * Pure circular particle starfield flowing left-to-right (zero 4-point sparkles).
 * Tiled twice across 0..600 so translating -50% -> 0% loops seamlessly.
 */
function PowerSliderStarfield(props: { density: StarfieldDensity }) {
  const showMedium = props.density !== "low";
  const showHigh = props.density === "high" || props.density === "max";
  const showMax = props.density === "max";
  return (
    <svg
      aria-hidden="true"
      className={styles["model-picker-starfield"]}
      data-density={props.density}
      viewBox="0 0 600 28"
      preserveAspectRatio="none"
    >
      {[0, 300].map((offset) => (
        <g key={offset} transform={`translate(${offset} 0)`}>
          <circle cx="24" cy="9" r="0.95" fill="currentColor" opacity="0.55" />
          <circle cx="76" cy="20" r="1.05" fill="currentColor" opacity="0.65" />
          <circle cx="142" cy="11" r="0.9" fill="currentColor" opacity="0.5" />
          <circle cx="212" cy="19" r="1.15" fill="currentColor" opacity="0.72" />
          <circle cx="268" cy="10" r="1.0" fill="currentColor" opacity="0.6" />
          {showMedium ? (
            <>
              <circle cx="48" cy="18" r="0.85" fill="currentColor" opacity="0.52" />
              <circle cx="110" cy="8" r="1.1" fill="currentColor" opacity="0.7" />
              <circle cx="176" cy="21" r="0.95" fill="currentColor" opacity="0.6" />
              <circle cx="240" cy="14" r="1.15" fill="currentColor" opacity="0.76" />
            </>
          ) : null}
          {showHigh ? (
            <>
              <circle cx="66" cy="10" r="0.95" fill="currentColor" opacity="0.62" />
              <circle cx="94" cy="16" r="1.2" fill="currentColor" opacity="0.84" />
              <circle cx="166" cy="19" r="1.05" fill="currentColor" opacity="0.72" />
              <circle cx="192" cy="8" r="1.25" fill="currentColor" opacity="0.86" />
              <circle cx="240" cy="9" r="0.95" fill="currentColor" opacity="0.66" />
              <circle cx="284" cy="18" r="1.15" fill="currentColor" opacity="0.8" />
            </>
          ) : null}
          {showMax ? (
            <>
              <circle cx="24" cy="20" r="1.1" fill="currentColor" opacity="0.78" />
              <circle cx="34" cy="20" r="1.3" fill="currentColor" opacity="0.94" />
              <circle cx="114" cy="12" r="1.15" fill="currentColor" opacity="0.82" />
              <circle cx="126" cy="12" r="1.4" fill="currentColor" opacity="0.96" />
              <circle cx="152" cy="8" r="1.15" fill="currentColor" opacity="0.85" />
              <circle cx="208" cy="16" r="1.2" fill="currentColor" opacity="0.86" />
              <circle cx="222" cy="16" r="1.45" fill="currentColor" opacity="0.96" />
              <circle cx="260" cy="22" r="1.2" fill="currentColor" opacity="0.88" />
            </>
          ) : null}
        </g>
      ))}
    </svg>
  );
}

function moveBetweenRows(event: KeyboardEvent<HTMLElement>) {
  const arrow = event.key === "ArrowDown" || event.key === "ArrowUp";
  if (
    !arrow &&
    (event.key.length !== 1 ||
      event.key.trim() === "" ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.nativeEvent.isComposing)
  )
    return;
  if (!event.currentTarget.contains(event.target as Node)) return;
  const rows = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-effort-row]:not(:disabled)"),
  );
  const index = rows.findIndex((row) => row === event.currentTarget.ownerDocument.activeElement);
  const next = arrow
    ? rows[Math.min(rows.length - 1, Math.max(0, index + (event.key === "ArrowDown" ? 1 : -1)))]
    : [...rows.slice(index + 1), ...rows.slice(0, index + 1)].find((row) =>
        row.dataset.effortLevel?.toLowerCase().startsWith(event.key.toLowerCase()),
      );
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus();
  next.scrollIntoView({ block: "nearest" });
}

type SliderChoice = {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
};

// Thumb center sits 12px inside the fill's end (3px padding + 9px radius); stop dots share this inset.
const THUMB_CENTER_INSET_PX = 12;

function ReasoningPowerSlider(props: {
  ariaLabel: string;
  choices: ReadonlyArray<SliderChoice>;
  selectedId: string;
  disabled?: boolean;
  onSelect: (id: string) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const selectedIndex = Math.max(
    0,
    props.choices.findIndex((choice) => choice.id === props.selectedId),
  );
  const shown = props.choices.some((choice) => choice.id === props.selectedId);
  const activeChoice = props.choices[selectedIndex];
  const visuals = resolvePowerVisuals({
    selectedId: activeChoice?.id,
    selectedIndex,
    count: props.choices.length,
  });
  const labelFitsInside = visuals.percent >= 25;

  const pickAtClientX = (clientX: number) => {
    if (props.disabled || props.choices.length === 0) return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const inset = THUMB_CENTER_INSET_PX;
    const usable = Math.max(1, rect.width - inset * 2);
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - inset) / usable));
    const nextIndex =
      props.choices.length <= 1 ? 0 : Math.round(ratio * (props.choices.length - 1));
    const target = props.choices[nextIndex];
    if (target && target.id !== props.selectedId) {
      props.onSelect(target.id);
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (props.disabled || event.button !== 0) return;
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    pickAtClientX(event.clientX);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || props.disabled) return;
    pickAtClientX(event.clientX);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (props.disabled || props.choices.length === 0) return;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = Math.min(props.choices.length - 1, selectedIndex + 1);
    } else if (event.key === "ArrowLeft") {
      nextIndex = Math.max(0, selectedIndex - 1);
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = props.choices.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    event.stopPropagation();
    const target = props.choices[nextIndex];
    if (target && target.id !== props.selectedId) {
      props.onSelect(target.id);
    }
    const radios = trackRef.current?.querySelectorAll<HTMLButtonElement>("[role='radio']");
    radios?.[nextIndex]?.focus();
  };

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={props.ariaLabel}
      className={cn(
        styles["model-picker-power-track"],
        "w-full",
        props.disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
      )}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-1 flex items-center justify-between px-2.5"
      >
        {props.choices.map((choice) => (
          <span key={choice.id} className="size-1 rounded-full bg-foreground/20" />
        ))}
      </div>

      <div
        className={cn(styles["model-picker-power-fill"], "pointer-events-none")}
        data-power-tier={visuals.tier}
        style={{
          width: `calc(${THUMB_CENTER_INSET_PX * 2}px + (100% - ${THUMB_CENTER_INSET_PX * 2}px) * ${visuals.percent / 100})`,
        }}
      >
        <PowerSliderStarfield density={visuals.density} />
        {labelFitsInside && activeChoice ? (
          <span className={styles["model-picker-power-label"]}>{activeChoice.label}</span>
        ) : null}
        <span className={styles["model-picker-power-thumb"]} />
      </div>

      {!labelFitsInside && activeChoice ? (
        <span className={styles["model-picker-power-label-outside"]}>{activeChoice.label}</span>
      ) : null}

      {/* Accessible radio stops span the track so click, Tab, arrows, and first-letter focus work natively. */}
      <div className="absolute inset-0 z-5 flex">
        {props.choices.map((choice, index) => {
          const isChecked = choice.id === props.selectedId;
          return (
            <button
              key={choice.id}
              type="button"
              role="radio"
              aria-checked={isChecked}
              aria-label={choice.label}
              disabled={props.disabled}
              data-effort-row
              data-effort-level={choice.label}
              tabIndex={shown ? (isChecked ? 0 : -1) : index === 0 ? 0 : -1}
              className="h-full flex-1 cursor-pointer rounded-full bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed"
              onClick={() => props.onSelect(choice.id)}
            />
          );
        })}
      </div>
    </div>
  );
}

type TraitsSelection = ReturnType<typeof useTraitsSelection>;

function EffortSliderSection(props: {
  control: ColumnControl;
  traits: TraitsSelection;
  locked: boolean;
}) {
  const gt = useGT();
  const messages = useMessages();
  const { control, traits, locked } = props;
  if (control.kind === "boolean") {
    const choices: ReadonlyArray<SliderChoice> = [
      { id: "false", label: gt({ context: "option state" })`Off` },
      { id: "true", label: gt({ context: "option state" })`On` },
    ];
    return (
      <ReasoningPowerSlider
        ariaLabel={control.descriptor.label}
        choices={choices}
        selectedId={control.descriptor.currentValue === true ? "true" : "false"}
        onSelect={(id) => traits.changeBoolean(control.descriptor.id, id === "true")}
      />
    );
  }
  const value = traits.selectValue(control.descriptor);
  const choices = selectableProviderOptionChoices(control.descriptor);
  return (
    <div className="flex flex-col gap-1.5">
      {locked ? (
        <div className="text-xs text-muted-foreground/80">{messages(ULTRATHINK_IN_BODY_NOTE)}</div>
      ) : null}
      <ReasoningPowerSlider
        ariaLabel={control.descriptor.label}
        choices={choices}
        selectedId={value}
        disabled={locked}
        onSelect={(id) => traits.changeSelect(control.descriptor, id)}
      />
    </div>
  );
}

const OPTION_CHIP =
  "flex h-7 min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-md px-1.5 text-left text-xs text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:bg-foreground/8 focus-visible:text-foreground";

function OptionMenuRow(props: {
  descriptor: SelectDescriptor;
  traits: TraitsSelection;
  tabStop: boolean;
}) {
  const gt = useGT();
  const { descriptor, traits } = props;
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const choices = selectableProviderOptionChoices(descriptor);
  const value = traits.selectValue(descriptor);
  const current = choices.find((choice) => choice.id === value)?.label ?? "";
  return (
    <Menu
      open={open}
      modal={false}
      onOpenChange={setOpen}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) return;
        const checked = popupRef.current?.querySelector<HTMLElement>(
          '[role="menuitemradio"][aria-checked="true"]',
        );
        checked?.focus({ preventScroll: true });
        checked?.scrollIntoView({ block: "nearest" });
      }}
    >
      <MenuTrigger
        render={
          <button
            ref={triggerRef}
            type="button"
            data-effort-row
            tabIndex={props.tabStop ? 0 : -1}
            aria-label={`${descriptor.label}: ${current}`}
            className={cn(
              OPTION_CHIP,
              "data-popup-open:bg-foreground/8 data-popup-open:text-foreground",
            )}
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight") return;
              event.preventDefault();
              event.stopPropagation();
              setOpen(true);
            }}
          />
        }
      >
        <span className="truncate text-muted-foreground">{descriptor.label}</span>
        <span className="text-muted-foreground/50" aria-hidden="true">
          ·
        </span>
        <span className="truncate font-medium text-foreground">{current}</span>
        <ChevronDownIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
      </MenuTrigger>
      <MenuPopup
        ref={popupRef}
        side="top"
        align="start"
        sideOffset={6}
        collisionAvoidance={{ fallbackAxisSide: "end" }}
        className="max-w-72"
        data-model-picker-option-menu
        {...composerFloatingLayerProps}
        onBlur={(event) => {
          // Base UI skips focus-out dismissal when a shortcut moves focus programmatically.
          // Check the positioner, not the popup, so Tab through its focus guards still works.
          const container = event.currentTarget.parentElement ?? event.currentTarget;
          if (
            event.relatedTarget instanceof Node &&
            !container.contains(event.relatedTarget) &&
            !triggerRef.current?.contains(event.relatedTarget)
          ) {
            setOpen(false);
          }
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft") return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
        }}
      >
        <MenuRadioGroup
          aria-label={descriptor.label}
          value={value}
          onValueChange={(next: string) => {
            if (next !== value) traits.changeSelect(descriptor, next);
          }}
        >
          {choices.map((choice) => (
            <MenuRadioItem key={choice.id} value={choice.id} closeOnClick>
              <span className="flex items-center gap-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{choice.label}</span>
                  {choice.description ? (
                    <span className="line-clamp-2 text-xs text-muted-foreground">
                      {choice.description}
                    </span>
                  ) : null}
                </span>
                {choice.isDefault ? (
                  <span className="text-xs text-muted-foreground/70">
                    {gt({ context: "marks the default option" })`Default`}
                  </span>
                ) : null}
                <MenuRadioItemIndicator />
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

function OptionSwitchRow(props: {
  descriptor: BooleanDescriptor;
  traits: TraitsSelection;
  tabStop: boolean;
}) {
  const { descriptor, traits } = props;
  const checked = descriptor.currentValue === true;
  return (
    <label className={cn(OPTION_CHIP, "has-focus-visible:bg-foreground/8")}>
      <span className="truncate text-foreground/85">{descriptor.label}</span>
      <Switch
        size="sm"
        checked={checked}
        onCheckedChange={(next) => traits.changeBoolean(descriptor.id, next)}
        aria-label={descriptor.label}
        data-effort-row
        tabIndex={props.tabStop ? 0 : -1}
      />
    </label>
  );
}

function SpeedSegment(props: {
  checked: boolean;
  label: string;
  compact?: boolean;
  speedKind?: "fast" | "ultrafast" | null;
  description?: string | undefined;
  onPick: () => void;
}) {
  const speedKind = props.speedKind ?? null;
  const isFast = speedKind === "fast" || speedKind === "ultrafast";
  const shortLabel = props.compact && isFast && !props.checked ? "" : props.label;
  const buttonProps = {
    type: "button",
    role: "radio",
    "aria-checked": props.checked,
    "aria-label": props.label,
    "data-checked": props.checked ? "true" : undefined,
    className: cn(
      styles["model-picker-speed-option"],
      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
    ),
    onClick: props.onPick,
  } as const;
  const content = (
    <>
      {isFast ? (
        <span className={cn("inline-flex items-center", props.checked && "text-warning")}>
          <FastBolt ultra={speedKind === "ultrafast"} />
        </span>
      ) : null}
      {shortLabel ? <span>{shortLabel}</span> : null}
    </>
  );
  if (!props.description) return <button {...buttonProps}>{content}</button>;
  return (
    <Tooltip>
      <TooltipTrigger render={<button {...buttonProps} />}>{content}</TooltipTrigger>
      <TooltipPopup side="top">{props.description}</TooltipPopup>
    </Tooltip>
  );
}

function SpeedControl(props: { traits: TraitsSelection }) {
  const gt = useGT();
  const { traits } = props;
  const { speedSelect, fastToggle } = splitSpeed(
    traits.selectDescriptors,
    traits.booleanDescriptors,
  );
  if (traits.modelIsUnavailable || (!speedSelect && !fastToggle)) return null;
  const choices = speedSelect ? selectableProviderOptionChoices(speedSelect) : [];
  const compact = choices.length >= 3;
  return (
    <div
      role="radiogroup"
      aria-label={speedSelect?.label ?? fastToggle?.label}
      className={cn(styles["model-picker-speed-group"], "shrink-0")}
    >
      {speedSelect
        ? choices.map((option) => (
            <SpeedSegment
              key={option.id}
              checked={option.id === traits.selectValue(speedSelect)}
              speedKind={serviceTierSpeed(option)}
              label={option.label}
              compact={compact}
              description={option.description}
              onPick={() => traits.changeSelect(speedSelect, option.id)}
            />
          ))
        : fastToggle
          ? ([false, true] as const).map((value) => (
              <SpeedSegment
                key={String(value)}
                checked={(fastToggle.currentValue === true) === value}
                speedKind={value ? "fast" : null}
                label={
                  value
                    ? gt({ context: "response speed" })`Fast`
                    : gt({ context: "response speed" })`Standard`
                }
                onPick={() => traits.changeBoolean(fastToggle.id, value)}
              />
            ))
          : null}
    </div>
  );
}

function EffortSectionContent(props: { traits: TraitsSelectionInput; speedTiers: boolean }) {
  const gt = useGT();
  const traits = useTraitsSelection(props.traits);
  const { effort, others } = columnControls(traits.selectDescriptors, traits.booleanDescriptors);
  const { speedSelect, fastToggle } = splitSpeed(
    traits.selectDescriptors,
    traits.booleanDescriptors,
  );
  const hasSpeed = !traits.modelIsUnavailable && (speedSelect !== null || fastToggle !== null);
  const visibleOthers = others;

  if (traits.modelIsUnavailable) {
    if (traits.descriptors.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5">
        {traits.descriptors.map((descriptor) => {
          const value = traits.currentLabel(descriptor);
          return value ? (
            <div key={descriptor.id} className="flex items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">{descriptor.label}</span>
              <span className="font-medium text-foreground/85">{value}</span>
            </div>
          ) : null;
        })}
      </div>
    );
  }

  if (!effort && !hasSpeed && visibleOthers.length === 0) {
    return (
      <div className="flex h-8 items-center px-3.5 text-xs text-muted-foreground">
        <T>No effort levels</T>
      </div>
    );
  }

  const locked =
    effort?.descriptor.id === traits.primarySelectDescriptor?.id && traits.ultrathinkInBodyText;
  const heading =
    effort?.descriptor.label ??
    (hasSpeed
      ? gt({ context: "heading for model speed control" })`Speed`
      : gt({ context: "heading for model options" })`Options`);

  return (
    <div
      className="flex flex-col gap-1.5 border-t border-border/70 bg-accent/45 px-3 py-2 dark:bg-foreground/4"
      onKeyDownCapture={moveBetweenRows}
    >
      {effort || hasSpeed ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{heading}</span>
          {props.speedTiers ? (
            <SpeedControl traits={traits} />
          ) : (
            <ComposerSpeedControl traits={props.traits} />
          )}
        </div>
      ) : null}

      {effort ? <EffortSliderSection control={effort} traits={traits} locked={locked} /> : null}

      {visibleOthers.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {visibleOthers.map((control, index) =>
            control.kind === "boolean" ? (
              <OptionSwitchRow
                key={control.descriptor.id}
                descriptor={control.descriptor}
                traits={traits}
                tabStop={(!effort || locked) && index === 0}
              />
            ) : (
              <OptionMenuRow
                key={control.descriptor.id}
                descriptor={control.descriptor}
                traits={traits}
                tabStop={(!effort || locked) && index === 0}
              />
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

/** The model picker's power zone: full-capsule reasoning slider, inline speed toggle, and optional extra controls. */
export function PlusModelEffort(props: {
  traits: TraitsSelectionInput | null;
  speedTiers: boolean;
}) {
  if (!props.traits) {
    return (
      <div className="flex h-8 items-center border-t border-border/60 bg-muted/20 px-3.5 text-xs text-muted-foreground">
        <T>No effort levels</T>
      </div>
    );
  }
  return <EffortSectionContent traits={props.traits} speedTiers={props.speedTiers} />;
}
