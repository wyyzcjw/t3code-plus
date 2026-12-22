#!/usr/bin/env node
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Schema from "effect/Schema";
import { Argument, Command } from "effect/cli";
import { gitLines } from "./check-changed.ts";
import { BRAND_ASSET_PATHS, DEVELOPMENT_PUBLIC_ICON_OVERRIDES } from "./lib/brand-assets.ts";

const TPLUS_WORDMARK_PATH =
  "M17.5 56V10.5H0V0H48V10.5H30.5V56H17.5ZM66.25 6H77.75V22.25H94V33.75H77.75V50H66.25V33.75H50V22.25H66.25V6Z";
const UPSTREAM_T3_GLYPH_MARKER = "M33.4509 93";
const ICON_COMPOSER_LAYER_FILES = [
  "grid.svg",
  "card-back.svg",
  "card-front.svg",
  "glyph.svg",
] as const;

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
  "apps/web/src/components/chat/ComposerControlsBar.tsx": ["<PlusUnifiedModelControls"],
  "apps/web/src/components/chat/ComposerPrimaryActions.tsx": [
    "bg-message-action",
    "text-message-action-foreground",
  ],
  "apps/web/src/components/Sidebar.tsx": [
    "<PlusNewChatBottom",
    "<SidebarEnvironmentFilter",
    "enrichSidebarThreadMenuItems",
  ],
  "apps/web/src/components/ChatView.tsx": [
    "<PlusNewChatHero",
    "<CitationContext",
    "<CommandAlert",
    "usePlusCyberPolicyRecoveryBannerItem(",
  ],
  "apps/server/src/ws.ts": [
    "WS_METHODS.plusDraftSave",
    "WS_METHODS.plusDraftSubscribe",
    "WS_METHODS.plusThreadInspectCleanup",
    "createLoadHistory(",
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
    "<PlusThreadDetailsConnectors",
    "<PlusThreadDetailsContext",
  ],
  "apps/web/src/components/usage/UsageLimitsPooled.tsx": ["plus.usage.accountManagement"],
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
  "apps/mobile/src/features/threads/ThreadSettingsSheet.tsx": ["plus.workspace.favoriteModelOrder"],
  "apps/mobile-nitro/src/features/modelPicker/ModelPicker.tsx": [
    "plus.workspace.favoriteModelOrder",
  ],
  "apps/server/src/provider/Drivers/AntigravityDriver.ts": [
    "plus.agent.antigravityMcpReuse",
    "prepareAntigravityHelperProfile",
  ],
  "apps/server/src/peer/RemoteDelegation.ts": ["matchProjectsByRepositoryIdentity"],
  "apps/server/src/peer/handoff/ThreadHandoff.ts": ["matchProjectsByRepositoryIdentity"],
  "apps/web/src/components/chat/TimelineUserMessageRow.tsx": [
    "plus.workspace.hideHostedPromptLinks",
  ],
  "apps/web/src/components/CommandPalette.tsx": ["plus.workspace.hideHostedPromptLinks"],
  "apps/web/src/hooks/useThreadActions.ts": ["plus.workspace.safeThreadCleanup"],
  "apps/web/src/components/settings/ProviderInstanceCard.tsx": ["<VersionDetails"],
  "apps/mobile/modules/t3-native-controls/ios/T3NativeControlsModule.swift": ["lowPowerModeChange"],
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
  ],
  "apps/mobile/src/plus/thread-list/useOrganization.ts": ["plus.mobile.threadGrouping"],
  "apps/web/src/plus/registry.ts": [
    "plus.agent.stallWatchdog",
    "plus.mobile.enhancedQuestions",
    "plus.mobile.lowPowerMode",
    "plus.mobile.threadGrouping",
    "plus.workspace.cliVersions",
    "plus.workspace.machineLoad",
    "plus.composer.cjkInput",
    "plus.chat.smartTables",
    "plus.workspace.rememberSettings",
    "plus.workspace.draftSync",
    "plus.workspace.environmentChips",
    "plus.chat.unifiedCitations",
    "plus.chat.sideChatGrouping",
    "plus.chat.contextInspector",
    "plus.usage.accountManagement",
    "plus.mobile.unifiedEnvironments",
    "plus.mobile.chatEnhancements",
    "plus.agent.recoveryAndSafety",
    "plus.workspace.safeThreadCleanup",
    "plus.agent.hideSenderNote",
    "plus.chat.citationRows",
    "plus.chat.imageCitations",
    "plus.usage.overviewEnhancements",
    "plus.agent.antigravityMcpReuse",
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
    ["apps/web/src/components/T3AppIcon.tsx", "assets/codeplus/apple-touch-180.png"],
    ["apps/mobile/src/components/brandAssets.ts", "assets/codeplus/apple-touch-180.png"],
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

  const logoSvg = yield* fs.readFileString("assets/codeplus/logo.svg");
  for (const segment of [
    "M17.5 56V10.5H0V0H48V10.5H30.5V56H17.5Z",
    "M66.25 6H77.75V22.25H94V33.75H77.75V50H66.25V33.75H50V22.25H66.25V6Z",
  ]) {
    if (!logoSvg.includes(segment)) errors.push("assets/codeplus/logo.svg drifted from T+ glyph");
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

  if (errors.length) return yield* Effect.fail(errors.join("\n"));
  yield* Console.log("Plus branding, wordmark, and icon consistency OK");
});

const preflight = Command.make(
  "preflight",
  { base: Argument.String("base"), target: Argument.String("target") },
  Effect.fn("Plus.preflight")(function* ({ base, target }) {
    if (![base, target].every((ref) => /^(?:(?:origin\/)?upstream-)?v\d+\.\d+\.\d+$/.test(ref)))
      return yield* Effect.fail("Expected stable refs such as upstream-v0.1.17 or v0.1.18");
    const changed = yield* gitLines(".", ["diff", "--name-only", base, target, "--"]);
    const fork = new Set(yield* gitLines(".", ["diff", "--name-only", base, "--"]));
    const hits = changed.filter(
      (file) => fork.has(file) || Object.hasOwn(wiring, file) || file.includes("/plus/"),
    );
    yield* Console.log(`${base} → ${target}: ${hits.length} paths to review\n${hits.join("\n")}`);
    yield* checkWiring();
    yield* checkBranding();
  }),
);
const command = Command.make("plus-guard").pipe(
  Command.withSubcommands([
    Command.make("locks", {}, () => checkWiring()),
    Command.make("branding", {}, () => checkBranding()),
    preflight,
  ]),
);
if (import.meta.main)
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
