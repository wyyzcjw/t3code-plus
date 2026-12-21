import {
  ANTIGRAVITY_PROBE_INTERVAL_KEY,
  ANTIGRAVITY_PROBE_INTERVAL_OPTIONS,
  resolveAntigravityProbeIntervalMinutes,
  type AntigravityProbeIntervalMinutes,
} from "@t3tools/shared/plus/cyberPolicyRecovery";
import { msg, useGT, useMessages, type Msg } from "gt-react";
import { Fragment, useSyncExternalStore } from "react";

import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import {
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "~/components/settings/settingsLayout";
import {
  useScopedSettings,
  useUpdateScopedSettings,
} from "~/components/settings/useScopedSettings";

import { getPrivacyStatus } from "./privacy/status";
import {
  isPlusEnabled,
  matchingPreset,
  mergePlusValues,
  PLUS_PACKS,
  PLUS_PRESETS,
  PLUS_SWITCHES,
  presetValues,
  resolvePlusValue,
  type PlusSwitch,
} from "./registry";

/**
 * TPlus Code settings section, rendered from the switch registry.
 * Off means upstream behavior; the Vanilla preset is the one-click rollback.
 */
const NARROW_QUERY = "(max-width: 899px)";

function useNarrowWindow(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(NARROW_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  );
}

export function PlusSettingsPanel() {
  // Plus E9: floating panels are disabled on mobile/narrow windows, so the
  // switch row is hidden there instead of offering a dead control.
  const narrowWindow = useNarrowWindow();
  const gt = useGT();
  const m = useMessages();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const record = settings.plus;
  const currentPreset = matchingPreset(record);

  const writeValues = (values: Readonly<Record<string, boolean | string | number>>) => {
    updateSettings({ plus: mergePlusValues(record, values) });
  };

  return (
    <SettingsPageContainer>
      <SettingsSection
        id="plus-presets"
        title={gt`TPlus Code`}
        description={gt`Turn off any enhancement to restore the original behavior.`}
      >
        <SettingsRow
          title={gt`Preset`}
          description={
            currentPreset === null
              ? gt`Custom combination.`
              : gt`Changing any switch marks the preset as custom. Vanilla turns everything off.`
          }
          control={
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={gt`Plus preset`}>
              {PLUS_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  size="sm"
                  variant={currentPreset === preset.id ? "default" : "outline"}
                  aria-pressed={currentPreset === preset.id}
                  onClick={() => writeValues(presetValues(preset.id))}
                >
                  {m(preset.label)}
                </Button>
              ))}
            </div>
          }
        />
      </SettingsSection>

      {PLUS_PACKS.map((pack) => (
        <SettingsSection key={pack.id} id={`plus-${pack.id}`} title={m(pack.label)}>
          {PLUS_SWITCHES.filter(
            (entry) =>
              entry.pack === pack.id &&
              !(narrowWindow && entry.id === "plus.workspace.floatingPanels"),
          ).map((entry) => (
            <Fragment key={entry.id}>
              <PlusSwitchRow entry={entry} record={record} onWrite={writeValues} />
              {entry.id === "plus.agent.recoveryAndSafety" ? (
                <AntigravityProbeIntervalRow record={record} onWrite={writeValues} />
              ) : null}
            </Fragment>
          ))}
          {pack.id === "privacy" ? <PrivacyLayerRows record={record} /> : null}
        </SettingsSection>
      ))}

      <SettingsSection id="plus-reset" title={gt`Reset`}>
        <SettingsRow
          title={gt`Restore Plus defaults`}
          description={gt`Back to the Full preset defaults. Restart-required items (telemetry) apply after restart.`}
          control={
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                writeValues({
                  ...presetValues("full"),
                  [ANTIGRAVITY_PROBE_INTERVAL_KEY]: 60,
                })
              }
            >
              {gt`Restore defaults`}
            </Button>
          }
        />
      </SettingsSection>
    </SettingsPageContainer>
  );
}

function PlusSwitchRow({
  entry,
  record,
  onWrite,
}: {
  readonly entry: PlusSwitch;
  readonly record: Readonly<Record<string, unknown>> | undefined;
  readonly onWrite: (values: Readonly<Record<string, boolean | string>>) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const value = resolvePlusValue(record, entry.id);
  const parentOff = entry.parentId !== undefined && !isPlusEnabled(record, entry.parentId);
  const dependencyOff = entry.dependsOn !== undefined && !isPlusEnabled(record, entry.dependsOn);
  const disabled = parentOff || dependencyOff;

  const badges = [
    entry.beta ? gt`Beta` : null,
    entry.requiresRestart ? gt`Restart required` : null,
    entry.desktopOnly ? gt`Desktop only` : null,
    entry.feature,
  ].filter((badge): badge is string => badge !== null);

  const description = dependencyOff
    ? `${m(entry.description)} ${gt`Turn on the usage data layer first.`}`
    : parentOff
      ? `${m(entry.description)} ${gt`The parent switch is off.`}`
      : m(entry.description);

  return (
    <SettingsRow
      serverScoped
      className={entry.parentId ? "ps-8 sm:ps-8" : undefined}
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>{m(entry.label)}</span>
          {badges.map((badge) => (
            <span
              key={badge}
              className="rounded-full border border-border px-1.5 py-px text-2xs leading-4 text-muted-foreground"
            >
              {badge}
            </span>
          ))}
        </span>
      }
      description={description}
      control={
        entry.options ? (
          <div className="flex gap-1.5" role="group" aria-label={m(entry.label)}>
            {entry.options.map((option) => (
              <Button
                key={option.value}
                size="sm"
                variant={value === option.value ? "default" : "outline"}
                aria-pressed={value === option.value}
                disabled={disabled}
                onClick={() => onWrite({ [entry.id]: option.value })}
              >
                {m(option.label)}
              </Button>
            ))}
          </div>
        ) : (
          <Switch
            checked={value === true}
            disabled={disabled}
            onCheckedChange={(checked) => onWrite({ [entry.id]: Boolean(checked) })}
            aria-label={m(entry.label)}
          />
        )
      }
    />
  );
}

const PROBE_INTERVAL_LABELS: Readonly<Record<AntigravityProbeIntervalMinutes, string | Msg>> = {
  15: msg("15m"),
  30: msg("30m"),
  60: msg("1h"),
  120: msg("2h"),
  240: msg("4h"),
  360: msg("6h"),
  720: msg("12h"),
  1440: msg("24h"),
};

function AntigravityProbeIntervalRow({
  record,
  onWrite,
}: {
  readonly record: Readonly<Record<string, unknown>> | undefined;
  readonly onWrite: (values: Readonly<Record<string, boolean | string | number>>) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const parentOff = !isPlusEnabled(record, "plus.agent.recoveryAndSafety");
  const selected = resolveAntigravityProbeIntervalMinutes(record);
  const description = parentOff
    ? `${gt`Minimum interval between automatic Antigravity quota checks to reduce rate-limit risk.`} ${gt`The parent switch is off.`}`
    : gt`Minimum interval between automatic Antigravity quota checks to reduce rate-limit risk.`;

  return (
    <SettingsRow
      serverScoped
      className="ps-8 sm:ps-8"
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>{gt`Antigravity quota polling interval`}</span>
          <span className="rounded-full border border-border px-1.5 py-px text-2xs leading-4 text-muted-foreground">
            T19
          </span>
        </span>
      }
      description={description}
      control={
        <div
          className="flex flex-wrap justify-end gap-1"
          role="group"
          aria-label={gt`Antigravity quota polling interval`}
        >
          {ANTIGRAVITY_PROBE_INTERVAL_OPTIONS.map((minutes) => (
            <Button
              key={minutes}
              size="xs"
              variant={selected === minutes ? "default" : "outline"}
              aria-pressed={selected === minutes}
              disabled={parentOff}
              onClick={() => onWrite({ [ANTIGRAVITY_PROBE_INTERVAL_KEY]: minutes })}
            >
              {m(PROBE_INTERVAL_LABELS[minutes])}
            </Button>
          ))}
        </div>
      }
    />
  );
}

function PrivacyLayerRows({
  record,
}: {
  readonly record: Readonly<Record<string, unknown>> | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const status = getPrivacyStatus(record);
  return (
    <>
      {status.layers.map((layer) => (
        <SettingsRow
          key={layer.id}
          serverScoped
          className="ps-8 sm:ps-8"
          title={m(layer.label)}
          description={m(layer.description)}
          control={
            <span className="text-sm text-muted-foreground">
              {layer.active ? gt`Active` : gt`Inactive`}
            </span>
          }
        />
      ))}
    </>
  );
}
