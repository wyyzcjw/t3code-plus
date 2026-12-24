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
  /** Feature id (E1-E11 / Plus). */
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
    id: "plus.composer.cjkInput",
    pack: "composer",
    label: msg("CJK input"),
    description: msg(
      "Recognize @ after Chinese, Japanese and Korean text and support full-width Markdown shortcuts.",
    ),
    defaultValue: true,
    feature: "T1",
  },
  {
    id: "plus.mobile.reasoningSlider",
    pack: "composer",
    label: msg("Mobile reasoning-depth slider"),
    description: msg("Use a gesture slider to choose reasoning effort in mobile model settings."),
    defaultValue: true,
    feature: "T31",
  },
  {
    id: "plus.mobile.mentionPreferences",
    pack: "composer",
    label: msg("Mobile @ mention preferences"),
    description: msg(
      "Configure which categories (threads, machines, models, workspace files) appear in the mobile @ menu.",
    ),
    defaultValue: true,
    feature: "T32",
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
    description: msg("Standard, Fast and Ultrafast in the model picker."),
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
    description: msg(
      "Shared by E5 usage displays. Off hides all usage display and stops collection.",
    ),
    defaultValue: true,
    feature: "E5",
  },
  {
    id: "plus.usage.topbar",
    pack: "usage",
    label: msg("Usage rings"),
    description: msg("Bottom-bar quota and context rings, or off."),
    defaultValue: "rings",
    options: [
      { value: "rings", label: msg("Rings") },
      { value: "off", label: msg("Off") },
    ],
    dependsOn: "plus.usage.dataLayer",
    feature: "E5",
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
    id: "plus.usage.byAccount",
    pack: "usage",
    label: msg("Account recommendations"),
    description: msg("Compare remaining limits and recommend an account by weekly reset time."),
    defaultValue: true,
    feature: "E11",
  },
  {
    id: "plus.usage.compactLimits",
    pack: "usage",
    label: msg("Compact usage limits"),
    description: msg("Show two columns and pace curves for timed quotas."),
    defaultValue: true,
    feature: "T37",
  },
  {
    id: "plus.usage.magpie",
    pack: "usage",
    label: msg("Magpie"),
    description: msg("Allow Magpie quota sources on this environment."),
    defaultValue: true,
    feature: "T38",
  },
  {
    id: "plus.usage.accountManagement",
    pack: "usage",
    label: msg("Usage account & model details"),
    description: msg(
      "Manage account remarks, provider and window visibility, and split model family from harness.",
    ),
    defaultValue: true,
    feature: "T16",
  },
  {
    id: "plus.usage.overviewEnhancements",
    pack: "usage",
    label: msg("Usage filters & environment overview"),
    description: msg(
      "Use exclusive-from-All filters, show per-environment share and breakdown, and omit noisy duplicate-source notices.",
    ),
    defaultValue: true,
    feature: "T22",
  },
  {
    id: "plus.chat.contextInspector",
    pack: "chat",
    label: msg("Context inspector & connectors"),
    description: msg(
      "Expand context usage breakdown, compact the session, and manage MCP connectors in thread details.",
    ),
    defaultValue: true,
    feature: "T15",
  },
  {
    id: "plus.mobile.chatEnhancements",
    pack: "chat",
    label: msg("Mobile chat media & quote tools"),
    description: msg(
      "Stack multi-photo messages, quote Markdown blocks on long-press, and customize composer controls.",
    ),
    defaultValue: true,
    feature: "T18",
  },
  {
    id: "plus.mobile.quickPhotoSheet",
    pack: "chat",
    label: msg("iOS quick photo sheet"),
    description: msg(
      "Open a native recent-photos sheet directly from the iOS composer + button with quick camera and file actions.",
    ),
    defaultValue: true,
    feature: "T30",
  },
  {
    id: "plus.chat.smartTables",
    pack: "chat",
    label: msg("Smart tables"),
    description: msg("Fit columns to content, expand wide tables and reflow PNG exports."),
    defaultValue: true,
    feature: "T2",
  },
  {
    id: "plus.chat.unifiedCitations",
    pack: "chat",
    label: msg("Selection citations"),
    description: msg("Quote selections in this chat or send them to a side chat."),
    defaultValue: true,
    feature: "T5",
  },
  {
    id: "plus.chat.citationRows",
    pack: "chat",
    label: msg("Standalone citation rows"),
    description: msg(
      "Place composer citations on their own line with circled numbers and inline comment previews.",
    ),
    defaultValue: true,
    feature: "T21",
  },
  {
    id: "plus.chat.imageCitations",
    pack: "chat",
    label: msg("Assistant image citations"),
    description: msg(
      "Cite assistant images with numbered badges, inline comments, and unified citation rows.",
    ),
    defaultValue: true,
    feature: "T26",
  },
  {
    id: "plus.chat.sideChatGrouping",
    pack: "chat",
    label: msg("Group side chats"),
    description: msg("Show active and unread side chats in Lineage and collapse read history."),
    defaultValue: true,
    feature: "T9",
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
    id: "plus.chat.inlineDiff",
    pack: "chat",
    label: msg("Inline diff"),
    description: msg("Red/green syntax-highlighted diffs in the conversation, folded by default."),
    defaultValue: true,
    feature: "E7",
  },
  {
    id: "plus.workspace.rememberSettings",
    pack: "workspace",
    label: msg("Remember settings section"),
    description: msg("Reopen the last settings section on this device."),
    defaultValue: true,
    feature: "T13",
  },
  {
    id: "plus.agent.stallWatchdog",
    pack: "workspace",
    label: msg("Command stall alerts"),
    description: msg(
      "Warn when an agent command might be waiting for input. Never stop it automatically.",
    ),
    feature: "T7",
    defaultValue: false,
    beta: true,
  },
  {
    id: "plus.mobile.enhancedQuestions",
    pack: "workspace",
    label: msg("Mobile question cards"),
    description: msg("Keep selected options and additional notes together on mobile."),
    feature: "T8",
    defaultValue: true,
  },
  {
    id: "plus.mobile.lowPowerMode",
    pack: "workspace",
    label: msg("iOS Low Power Mode"),
    description: msg("Reduce glass effects and motion when the device saves power."),
    feature: "T10",
    defaultValue: true,
  },
  {
    id: "plus.mobile.threadGrouping",
    pack: "workspace",
    label: msg("Mobile thread organization"),
    description: msg("Group and sort chats on mobile."),
    feature: "T11",
    defaultValue: true,
  },
  {
    id: "plus.workspace.cliVersions",
    pack: "workspace",
    label: msg("Agent CLI versions"),
    description: msg("Show installed and latest versions for agents on this machine."),
    feature: "T12",
    defaultValue: true,
  },
  {
    id: "plus.workspace.machineLoad",
    pack: "workspace",
    label: msg("Machine load history"),
    description: msg("Expand machine load to compare CPU, memory and disk usage."),
    feature: "T14",
    defaultValue: true,
  },
  {
    id: "plus.mobile.unifiedEnvironments",
    pack: "workspace",
    label: msg("Unified mobile environments"),
    description: msg("Combine mobile machines into one orderable list with a connection map view."),
    feature: "T17",
    defaultValue: true,
  },
  {
    id: "plus.mobile.environmentTelemetry",
    pack: "workspace",
    parentId: "plus.mobile.unifiedEnvironments",
    label: msg("Mobile environment cards"),
    description: msg("Show live CPU, memory and disk usage on connected machines."),
    feature: "T33",
    defaultValue: true,
  },
  {
    id: "plus.mobile.connectionMap",
    pack: "workspace",
    parentId: "plus.mobile.unifiedEnvironments",
    label: msg("Interactive connection map"),
    description: msg("Explore routes and links between machines on mobile."),
    feature: "T34",
    defaultValue: true,
  },
  {
    id: "plus.mobile.nativeTerminal",
    pack: "workspace",
    label: msg("iOS terminal enhancements"),
    description: msg("Reset input when switching terminals and match menus to the terminal theme."),
    feature: "T35",
    defaultValue: true,
  },
  {
    id: "plus.mobile.usageWidget",
    pack: "workspace",
    label: msg("iOS usage widget"),
    description: msg("Show multiple providers, quota periods and reset times on the Home Screen."),
    feature: "T36",
    defaultValue: true,
  },
  {
    id: "plus.agent.recoveryAndSafety",
    pack: "workspace",
    label: msg("Policy recovery & safe quota polling"),
    description: msg(
      "Recover from safety-flagged turns across models and configure Antigravity quota polling intervals.",
    ),
    feature: "T19",
    defaultValue: true,
  },
  {
    id: "plus.agent.antigravityPromptSuggestions",
    pack: "composer",
    label: msg("Antigravity prompt suggestions"),
    description: msg(
      "Requires Suggest next prompt. Sends the latest exchange to a separate Antigravity session after each reply. This uses extra quota.",
    ),
    feature: "Plus",
    beta: true,
    defaultValue: false,
  },
  {
    id: "plus.agent.antigravityMcpReuse",
    pack: "workspace",
    label: msg("Antigravity MCP reuse & isolated helpers"),
    description: msg(
      "Reuse global Antigravity MCP config while isolating title and suggestion helpers from external MCP servers.",
    ),
    feature: "T23",
    defaultValue: true,
  },
  {
    id: "plus.workspace.providerOrder",
    pack: "workspace",
    label: msg("Custom provider order"),
    description: msg(
      "Reorder provider instances in Settings and sync that order across model pickers and usage views.",
    ),
    feature: "T24",
    defaultValue: true,
  },
  {
    id: "plus.workspace.favoriteModelOrder",
    pack: "workspace",
    label: msg("Custom favorite model order"),
    description: msg(
      "Reorder favorite models across providers in Settings and sync that order across web and mobile pickers.",
    ),
    feature: "T28",
    defaultValue: true,
  },
  {
    id: "plus.workspace.frostedContextMenu",
    pack: "workspace",
    label: msg("Frosted context menu & quick pop-out"),
    description: msg(
      "Use the frosted DOM context menu with icons on desktop and show quick pop-out actions for threads.",
    ),
    feature: "T27",
    defaultValue: true,
  },
  {
    id: "plus.workspace.multiRemoteMatch",
    pack: "workspace",
    label: msg("Multi-remote repository matching"),
    description: msg(
      "Match repositories across custom or renamed Git remotes when handing off or delegating tasks.",
    ),
    feature: "T25",
    defaultValue: true,
  },
  {
    id: "plus.workspace.hideHostedPromptLinks",
    pack: "workspace",
    label: msg("Hide hosted prompt link actions"),
    description: msg("Hide Copy prompt link actions that point to the upstream hosted web app."),
    parentId: "plus.workspace.multiRemoteMatch",
    feature: "T25",
    defaultValue: true,
  },
  {
    id: "plus.workspace.safeThreadCleanup",
    pack: "workspace",
    label: msg("Safe worktree cleanup & decision filter"),
    description: msg(
      "Inspect uncommitted changes and active sessions before deleting worktree threads, and filter mobile chats needing decisions.",
    ),
    feature: "T20",
    defaultValue: true,
  },
  {
    id: "plus.agent.hideSenderNote",
    pack: "workspace",
    label: msg("Omit sender context note"),
    description: msg("Skip prepending [User sent this message from ...] metadata to prompts."),
    parentId: "plus.workspace.safeThreadCleanup",
    feature: "T20",
    defaultValue: false,
  },
  {
    id: "plus.workspace.draftSync",
    pack: "workspace",
    label: msg("Sync text drafts"),
    description: msg(
      "Share unsent text in the same thread across devices connected to this machine. Attachments stay local.",
    ),
    defaultValue: false,
    beta: true,
    feature: "T3",
  },
  {
    id: "plus.workspace.environmentChips",
    pack: "workspace",
    label: msg("Environment shortcuts"),
    description: msg("Filter by machine, Shift-click to select several and drag to reorder."),
    defaultValue: true,
    feature: "T4",
  },
  {
    id: "plus.workspace.workingThreadsTop",
    pack: "workspace",
    label: msg("Pin working threads to top"),
    description: msg(
      "Extract working threads into an expanded Working section near the top of the thread list in both flat and folder views.",
    ),
    defaultValue: true,
    feature: "T29",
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
    defaultValue: false,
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
    id: "plus.workspace.newChatLayout",
    pack: "workspace",
    label: msg("New thread layout"),
    description: msg("Keep the composer at the bottom with machine and project controls above it."),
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
      "plus.workspace.sidebarSearch",
      "plus.workspace.newChatBottom",
      "plus.workspace.newChatLayout",
      "plus.chat.timelineFold",
    ],
  },
  {
    id: "privacy",
    label: msg("Privacy"),
    enabled: ["plus.privacy.noTelemetry", "plus.workspace.tray", "plus.workspace.tray.closeToTray"],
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
  values: Readonly<Record<string, PlusSwitchValue | number | ReadonlyArray<string>>>,
): Record<string, unknown> {
  return { ...record, ...values };
}
