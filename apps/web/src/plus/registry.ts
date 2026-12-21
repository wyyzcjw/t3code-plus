// Plus switch registry: stored in server settings.json under `plus`, keyed by
// full switch id. Missing keys use registry defaults; unknown keys are kept.
// On = enhancement enabled, off = upstream behavior. Defaults: pixel D1-D8.
import { msg, type Msg } from "gt-react";

export type PlusPack = "theme" | "privacy" | "composer" | "usage" | "chat" | "workspace";

export type PlusSwitchValue = boolean | string;

export interface PlusSwitch {
  readonly id: string;
  readonly pack: PlusPack;
  readonly label: string | Msg;
  readonly description: string | Msg;
  readonly defaultValue: PlusSwitchValue;
  /** Choices for a single-select switch; absent means boolean. */
  readonly options?: ReadonlyArray<{ readonly value: string; readonly label: string | Msg }>;
  readonly requiresRestart?: boolean;
  readonly desktopOnly?: boolean;
  readonly beta?: boolean;
  /** Switch that must be on for this one to take effect. */
  readonly dependsOn?: string;
  /** Sub-switch, indented and disabled while the parent is off. */
  readonly parentId?: string;
  /** Feature id (E1-E10 / S3 / S5). */
  readonly feature: string;
}

export const PLUS_PACKS: ReadonlyArray<{
  readonly id: PlusPack;
  readonly label: string | Msg;
}> = [
  { id: "theme", label: msg("Theme") },
  { id: "privacy", label: msg("Privacy") },
  { id: "composer", label: msg("Composer") },
  { id: "usage", label: msg("Usage") },
  { id: "chat", label: msg("Chat") },
  { id: "workspace", label: msg("Workspace") },
];

export const PLUS_SWITCHES: ReadonlyArray<PlusSwitch> = [
  {
    id: "plus.theme.chatgpt",
    pack: "theme",
    label: msg("Plus App theme"),
    description: msg(
      "Light and dark modes, pale sidebar, card canvas. Off returns to the upstream theme; other Plus UI falls back to upstream colors.",
    ),
    defaultValue: true,
    feature: "E1",
  },
  {
    id: "plus.privacy.noTelemetry",
    pack: "privacy",
    label: msg("Disable telemetry"),
    description: msg(
      "Stops anonymous reporting, stops reading other tools' account files on this machine, and blocks telemetry domains in the desktop app. Applies as one group.",
    ),
    defaultValue: true,
    requiresRestart: true,
    feature: "E2",
  },
  {
    id: "plus.composer.enhanced",
    pack: "composer",
    label: msg("Composer enhancements"),
    description: msg(
      "Attachment menu, persistent permissions, thinking-depth slider and speed tiers.",
    ),
    defaultValue: true,
    feature: "E4",
  },
  {
    id: "plus.composer.plusMenu",
    pack: "composer",
    label: msg("Plus context menu"),
    description: msg("The + button lists seven kinds of context to attach."),
    defaultValue: true,
    parentId: "plus.composer.enhanced",
    feature: "E4",
  },
  {
    id: "plus.composer.persistentPermissions",
    pack: "composer",
    label: msg("Persistent permissions"),
    description: msg("The permission level stays visible; high levels ask before switching."),
    defaultValue: true,
    parentId: "plus.composer.enhanced",
    feature: "E4",
  },
  {
    id: "plus.composer.thinkingSlider",
    pack: "composer",
    label: msg("Thinking-depth slider"),
    description: msg("A slider over the model's reasoning levels in the model picker."),
    defaultValue: true,
    parentId: "plus.composer.enhanced",
    feature: "E4",
  },
  {
    id: "plus.composer.speedTiers",
    pack: "composer",
    label: msg("Speed tiers"),
    description: msg("Standard, Fast and Ultrafast in the model picker footer."),
    defaultValue: true,
    parentId: "plus.composer.enhanced",
    feature: "E4",
  },
  {
    id: "plus.composer.ultracode",
    pack: "composer",
    label: msg("Ultracode"),
    description: msg("Uses more of your quota while on."),
    defaultValue: false,
    parentId: "plus.composer.enhanced",
    feature: "E4",
  },
  {
    id: "plus.usage.dataLayer",
    pack: "usage",
    label: msg("Usage data layer"),
    description: msg("Shared by E5 and S3. Off hides all usage display and stops collection."),
    defaultValue: true,
    feature: "E5+S3",
  },
  {
    id: "plus.usage.topbar",
    pack: "usage",
    label: msg("Topbar usage"),
    description: msg("Rings and capsule show the same data; pick one."),
    defaultValue: "rings",
    options: [
      { value: "rings", label: msg("Rings") },
      { value: "capsule", label: msg("Capsule") },
      { value: "off", label: msg("Off") },
    ],
    dependsOn: "plus.usage.dataLayer",
    feature: "E5/S3",
  },
  {
    id: "plus.usage.tokPerSecond",
    pack: "usage",
    label: msg("Streaming tok/s"),
    description: msg("Show generation speed while streaming."),
    defaultValue: true,
    dependsOn: "plus.usage.dataLayer",
    feature: "E5",
  },
  {
    id: "plus.usage.loadRings",
    pack: "usage",
    label: msg("Machine load rings"),
    description: msg("CPU, memory and load ring indicators."),
    defaultValue: false,
    dependsOn: "plus.usage.dataLayer",
    feature: "E5",
  },
  {
    id: "plus.usage.multiAccountBadges",
    pack: "usage",
    label: msg("Multi-account badges"),
    description: msg("Letter badges tell accounts of the same provider apart."),
    defaultValue: true,
    dependsOn: "plus.usage.dataLayer",
    feature: "E5",
  },
  {
    id: "plus.usage.workbench",
    pack: "usage",
    label: msg("Usage workbench"),
    description: msg("Costs, tokens and limits in three tabs, opened from the sidebar."),
    defaultValue: true,
    dependsOn: "plus.usage.dataLayer",
    feature: "S3",
  },
  {
    id: "plus.chat.timelineFold",
    pack: "chat",
    label: msg("Timeline folding"),
    description: msg(
      "Folds repeated reads and writes of the same file, with a per-turn file-change card.",
    ),
    defaultValue: true,
    feature: "E6",
  },
  {
    id: "plus.chat.expandTasks",
    pack: "chat",
    label: msg("Auto-expand task lists"),
    description: msg("Show all steps in each task update in the conversation."),
    defaultValue: true,
    feature: "Plus",
  },
  {
    id: "plus.chat.stepCards",
    pack: "chat",
    label: msg("Step cards"),
    description: msg(
      "Terminal commands folded into plain-language step cards; nested inside timeline folds when both are on.",
    ),
    defaultValue: true,
    feature: "S5",
  },
  {
    id: "plus.chat.inlineDiff",
    pack: "chat",
    label: msg("Inline diff"),
    description: msg("Red/green syntax-highlighted diffs in the conversation, folded by default."),
    defaultValue: true,
    feature: "E7",
  },
  {
    id: "plus.workspace.tray",
    pack: "workspace",
    label: msg("System tray"),
    description: msg(
      "Closing the window hides it to the tray and long tasks keep running; reopen or quit from the tray menu.",
    ),
    defaultValue: true,
    desktopOnly: true,
    feature: "E3",
  },
  {
    id: "plus.workspace.tray.closeToTray",
    pack: "workspace",
    label: msg("Close to tray"),
    description: msg("Off restores close-to-quit on the window close button."),
    defaultValue: true,
    desktopOnly: true,
    parentId: "plus.workspace.tray",
    feature: "E3",
  },
  {
    id: "plus.workspace.tray.notifyOnComplete",
    pack: "workspace",
    label: msg("Notify on completion"),
    description: msg("Tray notification when a task finishes while the window is hidden."),
    defaultValue: true,
    desktopOnly: true,
    parentId: "plus.workspace.tray",
    feature: "E3",
  },
  {
    id: "plus.workspace.filesExplorer",
    pack: "workspace",
    label: msg("Files explorer"),
    description: msg(
      "All changes, changed and all files in layers; click to preview, double-click to keep.",
    ),
    defaultValue: true,
    feature: "E8",
  },
  {
    id: "plus.workspace.launcher",
    pack: "workspace",
    label: msg("Workspace launcher"),
    description: msg("New-tab search with one-key launch."),
    defaultValue: true,
    feature: "E9",
  },
  {
    id: "plus.workspace.floatingPanels",
    pack: "workspace",
    label: msg("Floating panels"),
    description: msg(
      "Drag tabs out into floating windows, Alt+S to swap sides, fullscreen status capsule. Floating windows hide with the tray. May conflict with upstream thread windows.",
    ),
    defaultValue: false,
    beta: true,
    feature: "E9",
  },
  {
    id: "plus.workspace.sidebarSearch",
    pack: "workspace",
    label: msg("Sidebar search"),
    description: msg("Persistent sidebar search with recent searches."),
    defaultValue: true,
    feature: "E10",
  },
  {
    id: "plus.workspace.newChatBottom",
    pack: "workspace",
    label: msg("New chat at bottom"),
    description: msg("Pin the new-chat entry to the bottom of the sidebar."),
    defaultValue: true,
    feature: "E10",
  },
];

const SWITCH_BY_ID = new Map(PLUS_SWITCHES.map((entry) => [entry.id, entry] as const));

export type PlusSettingsRecord = Readonly<Record<string, unknown>>;

export function resolvePlusValue(
  record: PlusSettingsRecord | null | undefined,
  id: string,
): PlusSwitchValue {
  const entry = SWITCH_BY_ID.get(id);
  if (!entry) return false;
  const stored = record?.[id];
  if (entry.options) {
    return typeof stored === "string" && entry.options.some((option) => option.value === stored)
      ? stored
      : entry.defaultValue;
  }
  return typeof stored === "boolean" ? stored : entry.defaultValue;
}

export function isPlusEnabled(record: PlusSettingsRecord | null | undefined, id: string): boolean {
  return resolvePlusValue(record, id) === true;
}

export function resolvePlusSettings(
  record: PlusSettingsRecord | null | undefined,
): Readonly<Record<string, PlusSwitchValue>> {
  return Object.fromEntries(
    PLUS_SWITCHES.map((entry) => [entry.id, resolvePlusValue(record, entry.id)]),
  );
}

export type PlusPresetId = "full" | "lite" | "privacy" | "theme" | "vanilla";

export const PLUS_PRESETS: ReadonlyArray<{
  readonly id: PlusPresetId;
  readonly label: string | Msg;
  /** Switch ids this preset turns on; other booleans off, choices off. */
  readonly enabled: ReadonlyArray<string>;
}> = [
  {
    id: "full",
    label: msg("Full"),
    enabled: PLUS_SWITCHES.filter((entry) => entry.defaultValue === true).map((entry) => entry.id),
  },
  {
    id: "lite",
    label: msg("Lite"),
    enabled: [
      "plus.theme.chatgpt",
      "plus.workspace.tray",
      "plus.workspace.tray.closeToTray",
      "plus.workspace.tray.notifyOnComplete",
      "plus.workspace.sidebarSearch",
      "plus.workspace.newChatBottom",
      "plus.chat.timelineFold",
    ],
  },
  {
    id: "privacy",
    label: msg("Privacy"),
    enabled: [
      "plus.privacy.noTelemetry",
      "plus.workspace.tray",
      "plus.workspace.tray.closeToTray",
      "plus.workspace.tray.notifyOnComplete",
    ],
  },
  { id: "theme", label: msg("Theme only"), enabled: ["plus.theme.chatgpt"] },
  { id: "vanilla", label: msg("Vanilla"), enabled: [] },
];

export function presetValues(presetId: PlusPresetId): Readonly<Record<string, PlusSwitchValue>> {
  const preset = PLUS_PRESETS.find((entry) => entry.id === presetId);
  const enabled = new Set(preset?.enabled ?? []);
  return Object.fromEntries(
    PLUS_SWITCHES.map((entry) => {
      if (entry.options) {
        return [entry.id, presetId === "full" ? entry.defaultValue : "off"];
      }
      return [entry.id, enabled.has(entry.id)];
    }),
  );
}

export function matchingPreset(record: PlusSettingsRecord | null | undefined): PlusPresetId | null {
  const current = resolvePlusSettings(record);
  for (const preset of PLUS_PRESETS) {
    const values = presetValues(preset.id);
    if (PLUS_SWITCHES.every((entry) => current[entry.id] === values[entry.id])) {
      return preset.id;
    }
  }
  return null;
}

export function mergePlusValues(
  record: PlusSettingsRecord | null | undefined,
  values: Readonly<Record<string, PlusSwitchValue>>,
): Record<string, unknown> {
  return { ...record, ...values };
}
