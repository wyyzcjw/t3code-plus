import { useNavigation } from "@react-navigation/native";
import { useMobileFlag } from "../useMobileFlag";
import { UnifiedEnvironmentList } from "./UnifiedEnvironmentList";
import { MobileEnvironmentMapView } from "./map/MobileEnvironmentMapView";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { msg, T, useGT, useMessages, Var, plural, part, type Msg } from "gt-react-native";
import { useState } from "react";
import { Modal, Pressable, TextInput, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import * as Dialog from "../../components/ui/Dialog";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { ThemedSwitch } from "../../components/ui/ThemedSwitch";
import { CloudEnvironmentRows } from "../../features/connection/CloudEnvironmentRows";
import { ConnectionStatusDot } from "../../features/connection/ConnectionStatusDot";
import { PullRequestRoutingSettings } from "../../features/connection/PullRequestRoutingSettings";
import type { RelayEnvironmentView } from "../../features/connection/useConnectionController";
import type { ConnectedEnvironmentSummary } from "../../state/remote-runtime-types";
import {
  applyMobileEnvironmentSummaryPrefs,
  useMobileEnvironmentPrefs,
} from "./mobileEnvironmentPrefs";

type ViewMode = "list" | "topology";

const VIEW_MODES: ReadonlyArray<{ readonly value: ViewMode; readonly label: string | Msg }> = [
  { value: "list", label: msg("List") },
  { value: "topology", label: msg("Connection map") },
];

function phaseLabelText(
  environment: ConnectedEnvironmentSummary,
  gt: ReturnType<typeof useGT>,
): string {
  if (!environment.isEnabled) return gt`Paused`;
  switch (environment.connectionState) {
    case "connected":
      return gt`Connected`;
    case "connecting":
    case "reconnecting":
      return gt`Connecting…`;
    default:
      return gt`Offline`;
  }
}

export function PlusUnifiedEnvironmentsView(props: {
  readonly onDraggingChange: (dragging: boolean) => void;
  readonly onMapChange: (active: boolean) => void;
  readonly localEnvironments: ReadonlyArray<ConnectedEnvironmentSummary>;
  readonly connectedCloudEnvironments: ReadonlyArray<ConnectedEnvironmentSummary>;
  readonly onOpenEnvironment: (environmentId: EnvironmentId) => void;
  readonly onReconnectEnvironment: (environmentId: EnvironmentId) => void;
  readonly onRemoveEnvironment: (environmentId: EnvironmentId) => void;
  readonly onSetEnvironmentEnabled: (environmentId: EnvironmentId, enabled: boolean) => void;
  readonly onSetEnvironmentPinned: (environmentId: EnvironmentId, pinned: boolean) => void;
  readonly showcaseAvailableEnvironments?: ReadonlyArray<RelayEnvironmentView>;
  readonly showcaseSignedIn?: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const [mode, setMode] = useState<ViewMode>("list");
  const navigation = useNavigation();
  const hig = useMobileFlag("plus.mobile.environmentTelemetry", null);
  const map = useMobileFlag("plus.mobile.connectionMap", null);
  const { prefs, moveEnvironment, setAlias, reorderEnvironments } = useMobileEnvironmentPrefs();
  const [renaming, setRenaming] = useState<{
    readonly environmentId: EnvironmentId;
    readonly fallbackName: string;
    readonly draft: string;
  } | null>(null);

  const rawCombined = [...props.localEnvironments, ...props.connectedCloudEnvironments];
  const rawNamesById = new Map(
    rawCombined.map((item) => [item.environmentId, item.environmentLabel] as const),
  );
  const unified = applyMobileEnvironmentSummaryPrefs(rawCombined, prefs);
  const orderedIds = unified.map((item) => item.environmentId);

  const openQuickActions = (item: ConnectedEnvironmentSummary, index: number) => {
    const originalName = rawNamesById.get(item.environmentId) ?? item.environmentLabel;
    const currentAlias = prefs.aliases?.[item.environmentId] ?? "";
    Dialog.alert(item.environmentLabel, item.displayUrl || phaseLabelText(item, gt), [
      {
        text: gt`Rename machine`,
        onPress: () =>
          setRenaming({
            environmentId: item.environmentId,
            fallbackName: originalName,
            draft: currentAlias || originalName,
          }),
      },
      {
        text: item.isPinned ? gt`Unpin` : gt`Pin to top`,
        onPress: () => props.onSetEnvironmentPinned(item.environmentId, !item.isPinned),
      },
      ...(index > 0
        ? [
            {
              text: gt`Move up`,
              onPress: () => moveEnvironment(orderedIds, item.environmentId, -1),
            },
          ]
        : []),
      ...(index < unified.length - 1
        ? [
            {
              text: gt`Move down`,
              onPress: () => moveEnvironment(orderedIds, item.environmentId, 1),
            },
          ]
        : []),
      ...(!item.isRelayManaged
        ? [
            {
              text: gt`Reconnect`,
              onPress: () => void props.onReconnectEnvironment(item.environmentId),
            },
          ]
        : []),
      {
        text: gt`Remove`,
        style: "destructive",
        onPress: () => props.onRemoveEnvironment(item.environmentId),
      },
      { text: gt`Cancel`, style: "cancel" },
    ]);
  };

  return (
    <View className="gap-5">
      <SegmentedControl
        className="w-full max-w-sm self-center"
        options={VIEW_MODES.map((opt) => ({ value: opt.value, label: m(opt.label) }))}
        selected={mode}
        onSelect={(next) => {
          props.onDraggingChange(false);
          props.onMapChange(next === "topology");
          setMode(next);
        }}
      />

      {mode === "list" && hig ? (
        <UnifiedEnvironmentList
          {...props}
          environments={unified}
          onReorderEnvironments={reorderEnvironments}
          onRename={(item) => {
            const fallbackName = rawNamesById.get(item.environmentId) ?? item.environmentLabel;
            setRenaming({
              environmentId: item.environmentId,
              fallbackName,
              draft: prefs.aliases?.[item.environmentId] || fallbackName,
            });
          }}
        />
      ) : mode === "list" ? (
        <>
          {unified.length === 0 ? (
            <View className="items-center gap-3 rounded-[24px] bg-grouped-card px-6 py-8">
              <View className="h-12 w-12 items-center justify-center rounded-[16px] bg-subtle">
                <SymbolView
                  name="point.3.connected.trianglepath.dotted"
                  size={20}
                  tintColorClassName="accent-icon-muted"
                  type="monochrome"
                />
              </View>
              <Text className="text-center text-sm leading-normal text-foreground-muted">
                <T>No environments connected yet.</T>
                {"\n"}
                <T>
                  Tap <Text className="font-t3-bold text-foreground">+</Text> to add one.
                </T>
              </Text>
            </View>
          ) : (
            <View className="overflow-hidden rounded-[24px] bg-grouped-card">
              {unified.map((environment, index) => {
                const statusText = phaseLabelText(environment, gt);
                const routeTag = environment.isRelayManaged ? "T3 Connect" : gt`Direct`;
                return (
                  <View
                    key={environment.environmentId}
                    className={index > 0 ? "border-t border-separator px-4 py-3.5" : "px-4 py-3.5"}
                  >
                    <View className="flex-row items-center gap-3">
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={environment.environmentLabel}
                        onPress={() => props.onOpenEnvironment(environment.environmentId)}
                        onLongPress={() => openQuickActions(environment, index)}
                        className="min-w-0 flex-1 flex-row items-center gap-3 active:opacity-70"
                      >
                        <View className="relative h-10 w-10 items-center justify-center rounded-2xl bg-subtle">
                          <SymbolView
                            name={environment.isRelayManaged ? "cloud" : "desktopcomputer"}
                            size={18}
                            tintColorClassName="accent-icon"
                          />
                          <View className="absolute -right-0.5 -bottom-0.5">
                            <ConnectionStatusDot
                              state={
                                environment.isEnabled ? environment.connectionState : "available"
                              }
                              pulse={
                                environment.isEnabled &&
                                (environment.connectionState === "connecting" ||
                                  environment.connectionState === "reconnecting")
                              }
                            />
                          </View>
                        </View>

                        <View className="min-w-0 flex-1 gap-0.5">
                          <View className="flex-row items-center gap-1.5">
                            <Text
                              numberOfLines={1}
                              className="shrink text-base font-t3-medium text-foreground"
                            >
                              {environment.environmentLabel}
                            </Text>
                            {environment.isPinned ? (
                              <SymbolView
                                name="pin"
                                size={11}
                                tintColorClassName="accent-primary"
                              />
                            ) : null}
                          </View>
                          <Text numberOfLines={1} className="text-xs text-foreground-muted">
                            {[routeTag, statusText, environment.displayUrl]
                              .filter(Boolean)
                              .join(" · ")}
                          </Text>
                        </View>
                      </Pressable>

                      {unified.length > 1 ? (
                        <View className="flex-row items-center gap-0.5">
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={gt`Move up`}
                            disabled={index === 0}
                            onPress={() =>
                              moveEnvironment(orderedIds, environment.environmentId, -1)
                            }
                            className="size-8 items-center justify-center rounded-full active:bg-subtle disabled:opacity-30"
                          >
                            <SymbolView
                              name="chevron.up"
                              size={13}
                              tintColorClassName="accent-icon-muted"
                            />
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={gt`Move down`}
                            disabled={index === unified.length - 1}
                            onPress={() =>
                              moveEnvironment(orderedIds, environment.environmentId, 1)
                            }
                            className="size-8 items-center justify-center rounded-full active:bg-subtle disabled:opacity-30"
                          >
                            <SymbolView
                              name="chevron.down"
                              size={13}
                              tintColorClassName="accent-icon-muted"
                            />
                          </Pressable>
                        </View>
                      ) : null}

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={gt`Machine options`}
                        onPress={() => openQuickActions(environment, index)}
                        className="size-8 items-center justify-center rounded-full active:bg-subtle"
                      >
                        <SymbolView
                          name="ellipsis"
                          size={15}
                          tintColorClassName="accent-icon-muted"
                        />
                      </Pressable>

                      <ThemedSwitch
                        value={environment.isEnabled}
                        onValueChange={(enabled) =>
                          props.onSetEnvironmentEnabled(environment.environmentId, enabled)
                        }
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <CloudEnvironmentRows
            connectedCloudEnvironments={[]}
            onOpenEnvironment={props.onOpenEnvironment}
            onSetEnvironmentEnabled={props.onSetEnvironmentEnabled}
            onSetEnvironmentPinned={props.onSetEnvironmentPinned}
            onRemoveEnvironment={props.onRemoveEnvironment}
            {...(props.showcaseAvailableEnvironments !== undefined
              ? { showcaseAvailableEnvironments: props.showcaseAvailableEnvironments }
              : {})}
            {...(props.showcaseSignedIn !== undefined
              ? { showcaseSignedIn: props.showcaseSignedIn }
              : {})}
          />
          <PullRequestRoutingSettings />
        </>
      ) : map ? (
        <MobileEnvironmentMapView
          onOpenEnvironment={props.onOpenEnvironment}
          onReconnectEnvironment={props.onReconnectEnvironment}
          onAddEnvironment={() => navigation.navigate("SettingsEnvironmentNew")}
          bottomInset={12}
        />
      ) : (
        <ConnectionTopologyMap environments={unified} onOpenEnvironment={props.onOpenEnvironment} />
      )}

      <Modal
        visible={renaming !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRenaming(null)}
      >
        <View className="flex-1 items-center justify-center bg-black/45 px-6">
          <View className="w-full max-w-sm gap-4 rounded-3xl bg-grouped-card p-5">
            <Text className="text-lg font-t3-bold text-foreground">
              <T>Rename machine</T>
            </Text>
            <TextInput
              value={renaming?.draft ?? ""}
              placeholder={renaming?.fallbackName ?? ""}
              maxLength={64}
              autoFocus
              onChangeText={(text) =>
                setRenaming((prev) => (prev ? { ...prev, draft: text } : null))
              }
              className="min-h-11 rounded-xl border border-border-subtle bg-background px-3.5 text-base text-foreground"
            />
            <View className="flex-row justify-end gap-2">
              {renaming && prefs.aliases?.[renaming.environmentId] ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setAlias(renaming.environmentId, "");
                    setRenaming(null);
                  }}
                  className="min-h-10 justify-center rounded-xl px-3"
                >
                  <Text className="text-sm font-t3-medium text-foreground-muted">
                    <T>Reset</T>
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => setRenaming(null)}
                className="min-h-10 justify-center rounded-xl px-3"
              >
                <Text className="text-sm font-t3-medium text-foreground-muted">
                  <T>Cancel</T>
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (renaming) {
                    const trimmed = renaming.draft.trim();
                    setAlias(
                      renaming.environmentId,
                      trimmed === renaming.fallbackName ? "" : trimmed,
                    );
                  }
                  setRenaming(null);
                }}
                className="min-h-10 justify-center rounded-xl bg-primary px-4"
              >
                <Text className="text-sm font-t3-bold text-primary-foreground">
                  <T>Save</T>
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ConnectionTopologyMap({
  environments,
  onOpenEnvironment,
}: {
  readonly environments: ReadonlyArray<ConnectedEnvironmentSummary>;
  readonly onOpenEnvironment: (environmentId: EnvironmentId) => void;
}) {
  const gt = useGT();
  const direct = environments.filter((env) => !env.isRelayManaged);
  const relay = environments.filter((env) => env.isRelayManaged);
  const activeCount = environments.filter(
    (env) => env.isEnabled && env.connectionState === "connected",
  ).length;

  return (
    <View className="gap-4">
      <View className="items-center rounded-[24px] bg-grouped-card p-4">
        <View className="flex-row items-center gap-2.5">
          <View className="size-9 items-center justify-center rounded-2xl bg-primary/15">
            <SymbolView name="iphone" size={18} tintColorClassName="accent-primary" />
          </View>
          <View>
            <Text className="text-base font-t3-bold text-foreground">
              <T>This device</T>
            </Text>
            <Text className="text-xs text-foreground-muted">
              {gt`${plural({ count: activeCount }, { one: part`${{ count: activeCount }} active route`, other: part`${{ count: activeCount }} active routes` })}`}
            </Text>
          </View>
        </View>
      </View>

      <TopologyChannelCard
        title={gt`Direct & Tailscale`}
        icon="wifi"
        environments={direct}
        emptyText={gt`No direct LAN or Tailscale machines configured.`}
        onOpenEnvironment={onOpenEnvironment}
      />

      <TopologyChannelCard
        // oxlint-disable-next-line t3code/no-untranslated-copy -- product service name
        title="T3 Connect Relay"
        icon="cloud"
        environments={relay}
        emptyText={gt`No cloud relay machines linked.`}
        onOpenEnvironment={onOpenEnvironment}
      />
    </View>
  );
}

function TopologyChannelCard({
  title,
  icon,
  environments,
  emptyText,
  onOpenEnvironment,
}: {
  readonly title: string;
  readonly icon: "wifi" | "cloud";
  readonly environments: ReadonlyArray<ConnectedEnvironmentSummary>;
  readonly emptyText: string;
  readonly onOpenEnvironment: (environmentId: EnvironmentId) => void;
}) {
  const gt = useGT();
  const onlineCount = environments.filter(
    (env) => env.isEnabled && env.connectionState === "connected",
  ).length;

  return (
    <View className="gap-3 rounded-[24px] bg-grouped-card p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <SymbolView name={icon} size={16} tintColorClassName="accent-icon" />
          <Text className="text-sm font-t3-bold text-foreground">{title}</Text>
        </View>
        <Text className="text-xs tabular-nums text-foreground-muted">
          <T>
            <Var>{onlineCount}</Var>/<Var>{environments.length}</Var> online
          </T>
        </Text>
      </View>

      {environments.length === 0 ? (
        <Text className="text-xs text-foreground-muted">{emptyText}</Text>
      ) : (
        <View className="ml-2 border-l-2 border-separator pl-3.5 gap-2.5">
          {environments.map((env) => (
            <Pressable
              key={env.environmentId}
              accessibilityRole="button"
              onPress={() => onOpenEnvironment(env.environmentId)}
              className="flex-row items-center justify-between rounded-2xl bg-subtle px-3.5 py-2.5 active:opacity-75"
            >
              <View className="min-w-0 flex-1 gap-0.5 pr-2">
                <View className="flex-row items-center gap-2">
                  <ConnectionStatusDot
                    state={env.isEnabled ? env.connectionState : "available"}
                    pulse={
                      env.isEnabled &&
                      (env.connectionState === "connecting" ||
                        env.connectionState === "reconnecting")
                    }
                  />
                  <Text numberOfLines={1} className="shrink text-sm font-t3-medium text-foreground">
                    {env.environmentLabel}
                  </Text>
                </View>
                {env.displayUrl ? (
                  <Text numberOfLines={1} className="text-2xs text-foreground-muted">
                    {env.displayUrl}
                  </Text>
                ) : null}
              </View>
              <View className="flex-row items-center gap-1.5">
                <Text className="text-xs text-foreground-muted">{phaseLabelText(env, gt)}</Text>
                <SymbolView
                  name="chevron.right"
                  size={11}
                  tintColorClassName="accent-foreground-tertiary"
                />
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
