#!/usr/bin/env node
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Schema from "effect/Schema";
import * as Argument from "effect/cli/Argument";
import * as Command from "effect/cli/Command";
import { gitLines } from "./check-changed.ts";
import { BRAND_ASSET_PATHS, DEVELOPMENT_PUBLIC_ICON_OVERRIDES } from "./lib/brand-assets.ts";
import {
  formatAuditMarkdown,
  isStableReleaseTag,
  runDualSourceAudit,
} from "./plus-audit-sources.ts";

const TPLUS_WORDMARK_PATH =
  "M0 0H410V95H260V462H155V95H0ZM527 59H610V174H725V259H610V380H527V259H413V174H527Z";
const UPSTREAM_T3_GLYPH_MARKER = "M33.4509 93";
// The T+ mark fitted into the upstream Wrapped T3 view box (15.5309 37 94.3941 56.96).
const TPLUS_WRAPPED_MARK_PATH =
  "M18.0353 37H68.5842V48.7126H50.0907V93.96H37.1453V48.7126H18.0353ZM83.0092 44.2741H93.2422V58.4525H107.4206V68.9321H93.2422V83.8502H83.0092V68.9321H68.9541V58.4525H83.0092Z";
const ICON_COMPOSER_LAYER_FILES = ["artwork.png"] as const;

const wiring: Record<string, readonly string[]> = {
  "apps/web/src/main.tsx": ["./plus/tokens.css"],
  "apps/web/src/components/chat/ChatComposer.tsx": [
    "<PlusComposerAttachMenu",
    "<PlusComposerQuotaRing",
    "<PlusComposerContextRing",
    "<PlusResidentPermissions",
    "plus.composer.cjkInput",
    "detectPlusTrigger",
  ],
  "apps/web/src/components/chat/ComposerControlsBar.tsx": [
    "<PlusUnifiedModelControls",
    "plusComposer.thinkingSlider",
  ],
  "apps/web/src/plus/composer/PlusUnifiedModelControls.tsx": [
    "<EffortSlider",
    "data-plus-harness-grid",
    "data-plus-switch-models",
  ],
  "apps/web/src/components/chat/ComposerPrimaryActions.tsx": [
    "bg-message-action",
    "text-message-action-foreground",
  ],
  "apps/web/src/components/Sidebar.tsx": [
    "<PlusNewChatBottom",
    "<SidebarEnvironmentFilter",
    "enrichSidebarThreadMenuItems",
    "resolveWorkingShelfPlacement",
  ],
  "apps/web/src/components/Sidebar.logic.ts": ["adjustInsertionSlotForTopWorkingShelf"],
  "apps/web/src/components/Sidebar.drag.ts": ["hasTopWorkingShelf"],
  "apps/web/src/components/ChatView.tsx": [
    "<PlusNewChatHero",
    "plus.workspace.newChatLayout",
    "<CitationContext",
    "<CommandAlert",
    "usePlusCyberPolicyRecoveryBannerItem(",
  ],
  "apps/web/src/components/BranchToolbar.tsx": ["<PlusDraftSettings"],
  "apps/web/src/components/BranchToolbarBranchSelector.tsx": ["<PlusDraftBranch"],
  "apps/server/src/ws.ts": [
    "WS_METHODS.plusDraftSave",
    "WS_METHODS.plusDraftSubscribe",
    "WS_METHODS.plusThreadInspectCleanup",
    "WS_METHODS.serverGetHostResources",
  ],
  "apps/server/src/server.ts": ["HostResources.layerWithHistory(", "plus.workspace.machineLoad"],
  "apps/server/src/resourceTelemetry/HostResources.ts": [
    "createLoadHistory(",
    "activeHistory.record(",
    "activeHistory.snapshot(",
  ],
  "apps/web/src/components/chat/ThreadRelationshipsControl.tsx": ["partitionSideChats("],
  "apps/mobile/src/features/threads/ThreadComposer.tsx": ["useDraftSync("],
  "apps/mobile-nitro/src/features/thread/Composer.tsx": [
    "useDraftSync(",
    "plus.mobile.chatEnhancements",
  ],
  "apps/web/src/components/ChatMarkdown.tsx": ["plus.chat.smartTables"],
  "apps/web/src/components/chat/MarkdownTable.tsx": ["<SmartTableExpand", "renderSmartTablePng"],
  "apps/web/src/components/ComposerPromptEditorTiptap.tsx": ["ComposerCjkMarkdownExtension"],
  "apps/web/src/components/settings/SettingsSidebarNav.tsx": ["useRememberSection("],
  "apps/web/src/routes/_chat.settings.tsx": ["redirectSettingsEntry(args, settingsEntry)"],
  "apps/web/src/components/chat/ThreadDetailsPanel.tsx": [
    "PlusMachineLoad",
    "<MachineLoadRings",
    "useDetailRings(",
    "<PlusThreadDetailsConnectors",
    "<PlusThreadDetailsContext",
  ],
  "apps/web/src/components/chat/ThreadDetailsUsage.tsx": [
    "<DetailQuotaRings",
    "<DetailContextPopover",
  ],
  "apps/web/src/components/DiffPanel.tsx": ["useFallbackPatch("],
  "apps/web/src/plus/inline-diff/InlineDiffCard.tsx": ["useFallbackPatch("],
  "apps/web/src/components/usage/UsageLimitsPooled.tsx": [
    "plus.usage.accountManagement",
    "plus.usage.byAccount",
    "plus.usage.compactLimits",
    "<AccountLimits",
    "<CompactLimits",
  ],
  "apps/web/src/components/settings/UsageProviderSettings.tsx": ["plus.usage.magpie"],
  "apps/server/src/usage/UsageLimitSources.ts": ["readMagpie", "plus.usage.magpie"],
  "apps/web/src/components/usage/UsagePage.tsx": [
    "plus.usage.accountManagement",
    "plus.usage.overviewEnhancements",
    "PlusUsageEnvironmentShareBar",
  ],
  "apps/web/src/components/chat/AssistantCitationChip.tsx": [
    "plus.chat.citationRows",
    "plus.chat.imageCitations",
    "<PlusCitationRow",
  ],
  "apps/web/src/components/chat/ChatMarkdownMedia.tsx": ["<PlusAssistantImageWrapper"],
  "apps/web/src/localApi.ts": ["isFrostedContextMenuEnabled"],
  "apps/web/src/components/chat/ModelPickerContent.tsx": [
    "plus.workspace.favoriteModelOrder",
    "sortByFavoriteModelOrder",
  ],
  "apps/web/src/components/settings/ProviderSettingsPanel.tsx": [
    "plus.workspace.providerOrder",
    "plus.workspace.favoriteModelOrder",
    "<PlusProviderOrderControls",
    "<PlusFavoriteModelsSection",
  ],
  "apps/mobile/src/features/usage/UsageRouteScreen.tsx": ["<PlusMobileUsageEnvironmentOverview"],
  "apps/mobile-nitro/src/features/usage/UsageScreen.tsx": ["<PlusNitroUsageEnvironmentOverview"],
  "apps/mobile/src/features/threads/ThreadMarkdownImage.tsx": ["usePlusMobileImageCitation"],
  "apps/mobile/src/features/threads/ThreadSettingsSheet.tsx": [
    "plus.workspace.favoriteModelOrder",
    "plus.mobile.reasoningSlider",
    "<PlusReasoningSliderRow",
  ],
  "apps/mobile-nitro/src/features/modelPicker/ModelPicker.tsx": [
    "plus.workspace.favoriteModelOrder",
  ],
  "packages/provider-acp/src/server/adapter.ts": ["flavor.samplePromptSuggestion"],
  "apps/server/src/orchestration-v2/Adapters/AntigravityAdapter.ts": [
    "options.samplePromptSuggestion",
  ],
  "apps/server/src/textGeneration/AntigravityTextGeneration.ts": ["generatePromptSuggestion"],
  "apps/server/src/provider/Drivers/AntigravityDriver.ts": [
    "readAntigravityMcpReuse",
    "plus.agent.antigravityPromptSuggestions",
    "prepareAntigravityHelperProfile",
  ],
  "apps/server/src/plus/antigravity/mcpProfile.ts": [
    "readAntigravityMcpReuse",
    "plus.agent.antigravityMcpReuse",
  ],
  "apps/server/src/peer/RemoteDelegation.ts": ["matchProjectsByRepositoryIdentity"],
  "apps/server/src/peer/handoff/ThreadHandoff.ts": ["matchProjectsByRepositoryIdentity"],
  "apps/web/src/components/chat/TimelineUserMessageRow.tsx": [
    "plus.workspace.hideHostedPromptLinks",
  ],
  "apps/web/src/components/CommandPalette.tsx": ["plus.workspace.hideHostedPromptLinks"],
  "apps/web/src/hooks/useThreadActions.ts": ["plus.workspace.safeThreadCleanup"],
  "apps/web/src/components/settings/ProviderInstanceDetail.tsx": ["<VersionDetails"],
  "apps/mobile/modules/t3-native-controls/ios/T3NativeControlsModule.swift": [
    "lowPowerModeChange",
    "presentPhotoSheet",
  ],
  "apps/mobile/src/features/threads/ComposerAttachmentButton.tsx": [
    "plus.mobile.quickPhotoSheet",
    "presentNativePhotoSheet",
  ],
  "apps/mobile/src/features/threads/use-composer-command-menu.ts": [
    "plus.mobile.mentionPreferences",
  ],
  "apps/mobile-nitro/src/features/thread/ComposerCommandMenu.tsx": [
    "plus.mobile.mentionPreferences",
  ],
  "apps/mobile/src/plus/environments/PlusUnifiedEnvironmentsView.tsx": [
    "<UnifiedEnvironmentList",
    "<MobileEnvironmentMapView",
  ],
  "apps/mobile/src/features/settings/SettingsEnvironmentDetailRouteScreen.tsx": [
    "<MobileMachineLoadSection",
  ],
  "apps/mobile/src/features/terminal/ThreadTerminalRouteScreen.tsx": ["plus.mobile.nativeTerminal"],
  "apps/mobile/src/widgets/SubscriptionUsageCoordinator.tsx": ["plus.mobile.usageWidget"],
  "apps/mobile/src/features/threads/PendingUserInputCard.tsx": ["plus.mobile.enhancedQuestions"],
  "apps/mobile/src/features/threads/ThreadFeed.tsx": [
    "<UserMessagePhotoDeck",
    "<PlusQuotableMarkdownBlocks",
    "<UserMessageCitationSegments",
  ],
  "apps/mobile/src/features/settings/SettingsEnvironmentsRouteScreen.tsx": [
    "<PlusUnifiedEnvironmentsView",
  ],
  "apps/mobile-nitro/src/features/thread/RequestCards.tsx": ["plus.mobile.enhancedQuestions"],
  "apps/mobile-nitro/src/features/home/HomeScreen.tsx": [
    "plus.mobile.threadGrouping",
    "plus.workspace.safeThreadCleanup",
    "plus.workspace.workingThreadsTop",
  ],
  "apps/desktop/src/app/DesktopStatePaths.ts": ['".tplus"'],
  "apps/desktop/src/app/DesktopUserData.ts": ['"tplus-code-v2"', '"tplus-code-dev"'],
  // E3 yields close-to-tray to upstream's DesktopTray (v0.1.18): only these hooks remain.
  "apps/desktop/src/window/DesktopWindow.ts": ["registerPlusTrayMainWindow("],
  "apps/desktop/src/app/DesktopApp.ts": ["installPlusTray("],
  "apps/desktop/src/ipc/methods/notificationBadge.ts": ["notifyPlusTrayTaskComplete("],
  "apps/mobile/src/features/home/HomeScreen.tsx": ["plus.workspace.workingThreadsTop"],
  "apps/mobile/src/plus/thread-list/useOrganization.ts": ["plus.mobile.threadGrouping"],
  "apps/web/src/plus/registry.ts": [
    "plus.agent.stallWatchdog",
    "plus.mobile.enhancedQuestions",
    "plus.mobile.lowPowerMode",
    "plus.mobile.threadGrouping",
    "plus.workspace.cliVersions",
    "plus.workspace.machineLoad",
    "plus.workspace.newChatLayout",
    "plus.composer.cjkInput",
    "plus.chat.smartTables",
    "plus.workspace.rememberSettings",
    "plus.workspace.draftSync",
    "plus.workspace.environmentChips",
    "plus.workspace.workingThreadsTop",
    "plus.chat.unifiedCitations",
    "plus.chat.sideChatGrouping",
    "plus.chat.contextInspector",
    "plus.usage.accountManagement",
    "plus.usage.byAccount",
    "plus.usage.compactLimits",
    "plus.usage.magpie",
    "plus.mobile.unifiedEnvironments",
    "plus.mobile.environmentTelemetry",
    "plus.mobile.connectionMap",
    "plus.mobile.nativeTerminal",
    "plus.mobile.usageWidget",

    "plus.mobile.chatEnhancements",
    "plus.mobile.quickPhotoSheet",
    "plus.mobile.reasoningSlider",
    "plus.mobile.mentionPreferences",
    "plus.agent.recoveryAndSafety",
    "plus.workspace.safeThreadCleanup",
    "plus.agent.hideSenderNote",
    "plus.chat.citationRows",
    "plus.chat.imageCitations",
    "plus.usage.overviewEnhancements",
    "plus.agent.antigravityMcpReuse",
    "plus.agent.antigravityPromptSuggestions",
    "plus.workspace.providerOrder",
    "plus.workspace.favoriteModelOrder",
    "plus.workspace.frostedContextMenu",
    "plus.workspace.multiRemoteMatch",
    "plus.workspace.hideHostedPromptLinks",
    'id: "vanilla"',
  ],
};

export const checkWiring = Effect.fn("Plus.checkWiring")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const errors: string[] = [];
  for (const [file, markers] of Object.entries(wiring)) {
    const source = yield* fs.readFileString(file);
    for (const marker of markers)
      if (!source.includes(marker)) errors.push(`${file} missing ${marker}`);
    if (
      file.endsWith("ComposerPrimaryActions.tsx") &&
      /StageBackdropButtonArt|!bg-transparent/.test(source)
    )
      errors.push(`${file} restored stage artwork or transparent send button`);
  }
  if (errors.length) return yield* Effect.fail(errors.join("\n"));
  yield* Console.log("Plus wiring OK");
});

const filesByteEqual = Effect.fn("Plus.filesByteEqual")(function* (left: string, right: string) {
  const fs = yield* FileSystem.FileSystem;
  const [leftExists, rightExists] = yield* Effect.all([fs.exists(left), fs.exists(right)]);
  if (!leftExists || !rightExists) return false;
  const [leftBytes, rightBytes] = yield* Effect.all([fs.readFile(left), fs.readFile(right)]);
  return Buffer.from(leftBytes).equals(Buffer.from(rightBytes));
});

const decodeTranslationCatalog = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
);

export const checkBranding = Effect.fn("Plus.checkBranding")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const errors: string[] = [];

  for (const dir of [
    "apps/web/src/i18n/translations",
    "apps/mobile/src/i18n/translations",
    "apps/desktop/src/i18n/translations",
  ] as const) {
    const files = (yield* fs.readDirectory(dir)).filter((name) => name.endsWith(".json"));
    const enRaw = yield* fs.readFileString(`${dir}/en.json`);
    const enKeys = new Set(Object.keys(yield* decodeTranslationCatalog(enRaw)));
    for (const file of files) {
      const content = yield* fs.readFileString(`${dir}/${file}`);
      if (content.includes("T3 Code"))
        errors.push(`${dir}/${file} contains upstream branding. Review generated translations.`);
      if (file !== "en.json") {
        const localeKeys = new Set(Object.keys(yield* decodeTranslationCatalog(content)));
        const missing = [...enKeys].filter((k) => !localeKeys.has(k)).length;
        const extra = [...localeKeys].filter((k) => !enKeys.has(k)).length;
        if (missing > 0 || extra > 0) {
          errors.push(`${dir}/${file} drifted from en.json (missing=${missing}, extra=${extra}).`);
        }
      }
    }
  }

  for (const [file, marker] of [
    ["apps/web/index.html", "<title>TPlus Code</title>"],
    ["apps/desktop/package.json", '"productName": "TPlus Code"'],
    ["NOTICE", "unofficial fork"],
    ["LICENSE", "T3 Tools"],
    ["apps/web/src/components/T3AppIcon.tsx", "assets/codeplus/icon-192x192.png"],
    ["apps/mobile/src/components/brandAssets.ts", "assets/codeplus/icon-192x192.png"],
    ["apps/web/src/components/sidebar/SidebarChrome.tsx", "<T3Wordmark"],
    ["apps/web/src/components/sidebar/SidebarChrome.tsx", '{"Code"}'],
    ["apps/web/src/components/ui/standalone-page.tsx", 'aria-label="TPlus Code"'],
    ["apps/mobile/src/components/CompactBrandTitle.tsx", 'WORDMARK_SUFFIX = "Code"'],
  ] as const) {
    if (!(yield* fs.readFileString(file)).includes(marker))
      errors.push(`${file} missing ${marker}`);
  }

  // Wordmark consistency across Web, Mobile, Mobile-Nitro, and standalone logo.svg
  for (const file of [
    "assets/codeplus/logo.svg",
    "assets/prod/logo.svg",
    "apps/docs/public/logo.svg",
    "apps/mobile/assets/widget/T3Mark.svg",
    "apps/mobile-nitro/ios/ReactNitroWidgets/Assets.xcassets/T3Mark.imageset/T3Mark.svg",
    "apps/mobile-nitro/android/app/src/main/res/drawable/ic_t3_wordmark.xml",
    "apps/mobile-nitro/android/app/src/main/res/drawable/agent_activity_mark.xml",
    "apps/mobile/modules/t3-agent-notifications/android/src/main/res/drawable/agent_activity_mark.xml",
    "apps/marketing/src/layouts/Layout.astro",
    "apps/web/src/components/T3Wordmark.tsx",
    "apps/mobile/src/components/T3Wordmark.tsx",
    "apps/mobile-nitro/ios/ReactNitro/Assets.xcassets/T3Wordmark.imageset/wordmark.svg",
  ] as const) {
    const content = yield* fs.readFileString(file);
    if (!content.includes(TPLUS_WORDMARK_PATH))
      errors.push(`${file} missing canonical T+ wordmark path`);
    if (content.includes(UPSTREAM_T3_GLYPH_MARKER))
      errors.push(`${file} still contains upstream T3 glyph path`);
  }

  // Wrapped renderers draw T3_WORDMARK_PATH in the upstream T3 view box; it must stay the fitted T+ mark.
  for (const file of [
    "apps/web/src/components/t3WordmarkPath.ts",
    "packages/client-runtime/src/state/wrapped.ts",
  ] as const) {
    const content = yield* fs.readFileString(file);
    if (!content.includes(TPLUS_WRAPPED_MARK_PATH))
      errors.push(`${file} T3_WORDMARK_PATH is not the fitted T+ mark`);
    if (content.includes(UPSTREAM_T3_GLYPH_MARKER))
      errors.push(`${file} still contains upstream T3 glyph path`);
  }

  // Brand asset pointers must stay rooted under assets/codeplus/
  for (const [key, assetPath] of Object.entries(BRAND_ASSET_PATHS)) {
    if (!assetPath.startsWith("assets/codeplus/")) {
      errors.push(`BRAND_ASSET_PATHS.${key} points outside assets/codeplus/: ${assetPath}`);
    } else if (!(yield* fs.exists(assetPath))) {
      errors.push(`BRAND_ASSET_PATHS.${key} target missing: ${assetPath}`);
    }
  }

  // Public web favicons/icons must stay byte-identical to assets/codeplus/ exports
  for (const override of DEVELOPMENT_PUBLIC_ICON_OVERRIDES) {
    const equal = yield* filesByteEqual(override.sourceRelativePath, override.targetRelativePath);
    if (!equal) {
      errors.push(
        `Icon mismatch: ${override.targetRelativePath} differs from ${override.sourceRelativePath} (run pnpm run icons:export)`,
      );
    }
  }

  // Icon Composer source layers must exist and stay mirrored in mobile-nitro AppIcon.icon
  for (const iconRoot of [
    "assets/codeplus/app-icon.icon",
    "apps/mobile-nitro/ios/ReactNitro/AppIcon.icon",
  ] as const) {
    if (yield* fs.exists(`${iconRoot}/Assets/text.svg`)) {
      errors.push(`${iconRoot}/Assets/text.svg should be removed (stale upstream/legacy layer)`);
    }
    const iconJson = yield* fs.readFileString(`${iconRoot}/icon.json`);
    for (const layer of ICON_COMPOSER_LAYER_FILES) {
      if (!iconJson.includes(`"${layer}"`)) {
        errors.push(`${iconRoot}/icon.json missing layer reference "${layer}"`);
      }
      if (!(yield* fs.exists(`${iconRoot}/Assets/${layer}`))) {
        errors.push(`${iconRoot}/Assets/${layer} is missing`);
      }
    }
  }
  for (const layer of ICON_COMPOSER_LAYER_FILES) {
    const equal = yield* filesByteEqual(
      `assets/codeplus/app-icon.icon/Assets/${layer}`,
      `apps/mobile-nitro/ios/ReactNitro/AppIcon.icon/Assets/${layer}`,
    );
    if (!equal) {
      errors.push(
        `Nitro AppIcon layer mismatch: apps/mobile-nitro/ios/ReactNitro/AppIcon.icon/Assets/${layer} differs from assets/codeplus/app-icon.icon/Assets/${layer}`,
      );
    }
  }

  // Upstream ci.yml must remain manual-dispatch only (Blacksmith runners unavailable here)
  const upstreamCi = yield* fs.readFileString(".github/workflows/ci.yml");
  const ciError = validateCiManualDispatchOnly(upstreamCi);
  if (ciError) errors.push(ciError);

  // Mobile and Nitro bundle identifiers, URL schemes, and CJK localizations must not drift
  const mobileAppConfig = yield* fs.readFileString("apps/mobile/app.config.ts");
  for (const marker of [
    'appName: "TPlus Code"',
    'scheme: "tpluscode"',
    'iosBundleIdentifier: "com.wyyzcjw.tpluscode"',
    'androidPackage: "com.wyyzcjw.tpluscode"',
    "CFBundleLocalizations",
    '"zh-Hans"',
    "NSPhotoLibraryUsageDescription",
  ]) {
    if (!mobileAppConfig.includes(marker)) {
      errors.push(`apps/mobile/app.config.ts missing ${marker}`);
    }
  }
  for (const forbidden of ["u.expo.dev/d763fcb8", "ARK85ZXQ4Z", "T3 Code"] as const) {
    if (mobileAppConfig.includes(forbidden)) {
      errors.push(`apps/mobile/app.config.ts still contains upstream marker "${forbidden}"`);
    }
  }

  const desktopArtifactScript = yield* fs.readFileString("scripts/build-desktop-artifact.ts");
  if (!desktopArtifactScript.includes('DESKTOP_APP_ID = "com.wyyzcjw.tpluscode"')) {
    errors.push(
      'scripts/build-desktop-artifact.ts missing DESKTOP_APP_ID = "com.wyyzcjw.tpluscode"',
    );
  }

  const nitroInfoPlist = yield* fs.readFileString("apps/mobile-nitro/ios/ReactNitro/Info.plist");
  for (const marker of [
    "<key>CFBundleLocalizations</key>",
    "<string>zh-Hans</string>",
    "Allow TPlus Code to use your camera",
  ]) {
    if (!nitroInfoPlist.includes(marker)) {
      errors.push(`apps/mobile-nitro/ios/ReactNitro/Info.plist missing ${marker}`);
    }
  }
  if (nitroInfoPlist.includes("T3 Code")) {
    errors.push('apps/mobile-nitro/ios/ReactNitro/Info.plist contains upstream "T3 Code" copy');
  }

  // Single source of truth for upstream & dual-source baselines
  const baselinesRaw = yield* fs.readFileString("docs/plus/baselines.json");
  const baselinesDecoded = yield* decodeBaselines(baselinesRaw).pipe(
    Effect.mapError((cause) => `docs/plus/baselines.json invalid: ${String(cause)}`),
  );
  if (!isStableReleaseTag(baselinesDecoded.upstream.stableTag)) {
    errors.push(
      `docs/plus/baselines.json upstream.stableTag must be vX.Y.Z, got ${baselinesDecoded.upstream.stableTag}`,
    );
  }
  if (!baselinesDecoded.excludedRepos.includes("zds-xiaoxin/stardust")) {
    errors.push('docs/plus/baselines.json excludedRepos must include "zds-xiaoxin/stardust"');
  }
  const syncDoc = yield* fs.readFileString("docs/plus/SYNC.md");
  if (!syncDoc.includes(baselinesDecoded.upstream.stableTag)) {
    errors.push(
      `docs/plus/SYNC.md drifted from docs/plus/baselines.json upstream.stableTag (${baselinesDecoded.upstream.stableTag})`,
    );
  }

  if (errors.length) return yield* Effect.fail(errors.join("\n"));
  yield* Console.log("Plus branding, wordmark, CI guard, mobile config, and icon consistency OK");
});

const BaselinesSchema = Schema.fromJsonString(
  Schema.Struct({
    schemaVersion: Schema.Literal(1),
    updatedAt: Schema.String,
    releaseVersion: Schema.String,
    upstream: Schema.Struct({
      repo: Schema.String,
      stableTag: Schema.String,
      anchorBranch: Schema.String,
    }),
    sources: Schema.Struct({
      enhancer: Schema.Struct({
        repo: Schema.String,
        commitSha: Schema.String,
        ignoredCommits: Schema.Array(Schema.String),
      }),
      t4code: Schema.Struct({
        repo: Schema.String,
        commitSha: Schema.String,
        ignoredCommits: Schema.Array(Schema.String),
      }),
    }),
    excludedRepos: Schema.Array(Schema.String),
  }),
);
const decodeBaselines = Schema.decodeUnknownEffect(BaselinesSchema);

export function validateCiManualDispatchOnly(ciYaml: string): string | null {
  const onBlockMatch = /^on:\s*\n((?:[ \t]+.*\n?)*)/m.exec(ciYaml);
  if (!onBlockMatch) {
    return ".github/workflows/ci.yml missing top-level `on:` trigger block";
  }
  const triggerKeys = [...onBlockMatch[1]!.matchAll(/^  ([a-zA-Z0-9_-]+):/gm)].map(
    (match) => match[1]!,
  );
  if (triggerKeys.length !== 1 || triggerKeys[0] !== "workflow_dispatch") {
    return `.github/workflows/ci.yml must trigger only on workflow_dispatch (found: ${triggerKeys.join(", ") || "none"})`;
  }
  return null;
}

const YELLOW_PATH_PATTERNS = [
  /^assets\/codeplus\//,
  /^apps\/web\/public\//,
  /^apps\/mobile-nitro\/ios\/ReactNitro\/(?:AppIcon\.icon\/|Assets\.xcassets\/T3Wordmark\.imageset\/|Info\.plist$)/,
  /^apps\/mobile\/app\.config\.ts$/,
  /\/T3Wordmark\.tsx$/,
  /^scripts\/lib\/brand-assets\.ts$/,
  /^apps\/[^/]+\/src\/i18n\/translations\/.*\.json$/,
  /^\.github\/workflows\/ci\.yml$/,
  /^(?:NOTICE|LICENSE)$/,
] as const;

export function isYellowSyncPath(file: string): boolean {
  return YELLOW_PATH_PATTERNS.some((pattern) => pattern.test(file));
}

export interface SyncPathBuckets {
  readonly red: ReadonlyArray<string>;
  readonly yellow: ReadonlyArray<string>;
  readonly plusIsolated: ReadonlyArray<string>;
  readonly otherOverlap: ReadonlyArray<string>;
  readonly greenCount: number;
}

export function classifySyncPaths(
  upstreamChanged: ReadonlyArray<string>,
  forkChanged: ReadonlySet<string>,
): SyncPathBuckets {
  const red: string[] = [];
  const yellow: string[] = [];
  const plusIsolated: string[] = [];
  const otherOverlap: string[] = [];
  let greenCount = 0;

  for (const file of upstreamChanged) {
    if (file.includes("/plus/")) {
      plusIsolated.push(file);
    } else if (Object.hasOwn(wiring, file)) {
      red.push(file);
    } else if (isYellowSyncPath(file)) {
      yellow.push(file);
    } else if (forkChanged.has(file)) {
      otherOverlap.push(file);
    } else {
      greenCount += 1;
    }
  }
  return { red, yellow, plusIsolated, otherOverlap, greenCount };
}

const preflight = Command.make(
  "preflight",
  { base: Argument.String("base"), target: Argument.String("target") },
  Effect.fn("Plus.preflight")(function* ({ base, target }) {
    if (![base, target].every((ref) => /^(?:(?:origin\/)?upstream-)?v\d+\.\d+\.\d+$/.test(ref)))
      return yield* Effect.fail("Expected stable refs such as upstream-v0.1.17 or v0.1.18");
    const changed = yield* gitLines(".", ["diff", "--name-only", base, target, "--"]);
    const fork = new Set(yield* gitLines(".", ["diff", "--name-only", base, "--"]));
    const buckets = classifySyncPaths(changed, fork);
    const totalReview =
      buckets.red.length +
      buckets.yellow.length +
      buckets.plusIsolated.length +
      buckets.otherOverlap.length;
    const formatBucket = (title: string, items: ReadonlyArray<string>) =>
      items.length === 0 ? `${title}: 0` : `${title} (${items.length}):\n  ${items.join("\n  ")}`;
    yield* Console.log(
      [
        `${base} -> ${target}: ${changed.length} upstream files (${buckets.greenCount} green, ${totalReview} to review)`,
        formatBucket("RED (core wiring)", buckets.red),
        formatBucket("YELLOW (brand/icons/i18n/CI/license)", buckets.yellow),
        formatBucket("PLUS (/plus/ isolated)", buckets.plusIsolated),
        formatBucket("OTHER (fork overlap)", buckets.otherOverlap),
      ].join("\n\n"),
    );
    yield* checkWiring();
    yield* checkBranding();
  }),
);

const audit = Command.make(
  "audit",
  {},
  Effect.fn("Plus.audit")(function* () {
    const report = yield* Effect.tryPromise({
      try: () => runDualSourceAudit(),
      catch: (cause) => (cause instanceof Error ? cause.message : String(cause)),
    });
    yield* Console.log(formatAuditMarkdown(report));
  }),
);

const command = Command.make("plus-guard").pipe(
  Command.withSubcommands([
    Command.make("locks", {}, () => checkWiring()),
    Command.make("branding", {}, () => checkBranding()),
    preflight,
    audit,
  ]),
);
if (import.meta.main)
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
