import { useAtomValue } from "@effect/atom-react";
import { hasRelayRoute } from "@t3tools/client-runtime/connection";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts";
import { applyCustomOrder, moveOrderKey } from "@t3tools/shared/plus/usageModelPresentation";
import { Atom } from "effect/reactivity";
import { msg, part, plural } from "gt-i18n";
import { Fragment, useState, type ComponentProps } from "react";
import { Text, View } from "nitro-ui-renderer";

import {
  CloudEnvironmentRows,
  ConnectionEnvironmentRow,
} from "../../features/settings/EnvironmentRows.tsx";
import { useMessages } from "../../i18n/messages.ts";
import { environmentPresentations } from "../../state/environments.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { serverEnvironment } from "../../state/server.ts";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";

type EnvironmentPresentation = ComponentProps<typeof ConnectionEnvironmentRow>["presentation"];

export const PLUS_MOBILE_ENV_PREFS_KEY = "plus.mobile.environmentPrefs";

export interface PlusMobileEnvironmentPrefs {
  readonly order?: ReadonlyArray<string>;
  readonly aliases?: Readonly<Record<string, string>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readPlusMobileEnvironmentPrefs(
  plusRecord: Readonly<Record<string, unknown>> | null | undefined,
): PlusMobileEnvironmentPrefs {
  const raw = plusRecord?.[PLUS_MOBILE_ENV_PREFS_KEY];
  if (!isRecord(raw)) return {};
  const order = Array.isArray(raw.order)
    ? raw.order.filter((item): item is string => typeof item === "string" && item.length > 0)
    : undefined;
  const aliases: Record<string, string> = {};
  if (isRecord(raw.aliases)) {
    for (const [key, value] of Object.entries(raw.aliases)) {
      if (typeof value === "string" && value.trim().length > 0) {
        aliases[key] = value.trim().slice(0, 64);
      }
    }
  }
  return {
    ...(order && order.length > 0 ? { order } : {}),
    ...(Object.keys(aliases).length > 0 ? { aliases } : {}),
  };
}

const localOverrideAtom = Atom.make<PlusMobileEnvironmentPrefs | null>(null).pipe(
  Atom.keepAlive,
  Atom.withLabel("nitro:plus:environment-prefs-override"),
);

export function useNitroEnvironmentPrefs() {
  const presentations = useAtomValue(environmentPresentations.presentationsAtom);
  const localOverride = useAtomValue(localOverrideAtom);
  let hostEnvironmentId: EnvironmentId | null = null;
  let plusRecord: Readonly<Record<string, unknown>> | undefined;
  for (const [envId, presentation] of presentations) {
    if (presentation.serverConfig) {
      hostEnvironmentId = envId;
      plusRecord = presentation.serverConfig.settings.plus;
      break;
    }
  }
  const prefs = localOverride ?? readPlusMobileEnvironmentPrefs(plusRecord);

  const savePrefs = async (next: PlusMobileEnvironmentPrefs) => {
    appAtomRegistry.set(localOverrideAtom, next);
    if (!hostEnvironmentId) return;
    try {
      await runAtomCommand(appAtomRegistry, serverEnvironment.updateSettings, {
        environmentId: hostEnvironmentId,
        input: {
          patch: {
            plus: {
              ...plusRecord,
              [PLUS_MOBILE_ENV_PREFS_KEY]: next,
            },
          },
        },
      });
    } finally {
      if (appAtomRegistry.get(localOverrideAtom) === next) {
        appAtomRegistry.set(localOverrideAtom, null);
      }
    }
  };

  const moveEnvironment = (currentIds: ReadonlyArray<string>, targetId: string, delta: -1 | 1) => {
    const nextOrder = moveOrderKey(currentIds, targetId, delta);
    if (!nextOrder) return;
    void savePrefs({ ...prefs, order: nextOrder });
  };

  return { prefs, moveEnvironment };
}

export function applyNitroEnvironmentCandidatePrefs<
  T extends { readonly environmentId: EnvironmentId; readonly label: string },
>(items: ReadonlyArray<T>, prefs: PlusMobileEnvironmentPrefs): T[] {
  const ordered = applyCustomOrder(items, (item) => item.environmentId, prefs.order);
  if (!prefs.aliases) return ordered;
  return ordered.map((item) => {
    const alias = prefs.aliases?.[item.environmentId];
    return alias ? { ...item, label: alias } : item;
  });
}

export function PlusNitroUnifiedEnvironments(props: {
  readonly presentations: ReadonlyArray<EnvironmentPresentation>;
  readonly onOpenEnvironment: (environmentId: EnvironmentId) => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const [mode, setMode] = useState<"list" | "topology">("list");
  const { prefs, moveEnvironment } = useNitroEnvironmentPrefs();

  const sortedBase = [...props.presentations].sort((a, b) => {
    const ap = a.entry.pinned === true ? 0 : 1;
    const bp = b.entry.pinned === true ? 0 : 1;
    return ap - bp;
  });
  const unified = applyCustomOrder(
    sortedBase,
    (item) => item.entry.target.environmentId,
    prefs.order,
  );
  const orderedIds = unified.map((item) => item.entry.target.environmentId);

  const direct = unified.filter((item) => !hasRelayRoute(item.entry));
  const relay = unified.filter((item) => hasRelayRoute(item.entry));
  const activeCount = unified.filter(
    (item) => item.entry.enabled && item.connection.phase === "connected",
  ).length;

  return (
    <View layout={{ gap: 16 }}>
      <View
        layout={{ flexDirection: "row", padding: 3, gap: 4 }}
        style={{ background: theme.subtle, cornerRadius: 12 }}
      >
        {(
          [
            { id: "list", label: m(msg("List")) },
            { id: "topology", label: m(msg("Connection map")) },
          ] as const
        ).map((tab) => {
          const active = mode === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setMode(tab.id)}
              layout={{
                flex: 1,
                height: 32,
                alignItems: "center",
                justifyContent: "center",
              }}
              style={active ? { background: theme.groupedCard, cornerRadius: 9 } : undefined}
            >
              <Text
                fontSize={13}
                fontWeight={active ? "semibold" : "medium"}
                color={active ? theme.foreground : theme.secondary}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {mode === "list" ? (
        <>
          {unified.length === 0 ? (
            <View
              layout={{
                alignItems: "center",
                gap: 12,
                paddingLeft: 24,
                paddingRight: 24,
                paddingTop: 32,
                paddingBottom: 32,
              }}
              style={{ background: theme.groupedCard, cornerRadius: 24 }}
            >
              <View
                layout={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
                style={{ background: theme.subtle, cornerRadius: 16 }}
              >
                <Icon
                  name="point.3.connected.trianglepath.dotted"
                  size={20}
                  color={theme.iconMuted}
                />
              </View>
              <Text fontSize={14} color={theme.secondary} numberOfLines={0}>
                {m(msg("No environments connected yet."))}
              </Text>
              <Text fontSize={14} color={theme.secondary} numberOfLines={0}>
                {m(msg("Tap + to add one."))}
              </Text>
            </View>
          ) : (
            <View
              layout={{ overflow: "hidden" }}
              style={{ background: theme.groupedCard, cornerRadius: 24 }}
            >
              {unified.map((presentation, index) => {
                const envId = presentation.entry.target.environmentId;
                return (
                  <Fragment key={envId}>
                    {index === 0 ? null : (
                      <View
                        layout={{ height: 1, marginLeft: 16 }}
                        style={{ background: theme.separator }}
                      />
                    )}
                    <View layout={{ flexDirection: "row", alignItems: "center" }}>
                      <View layout={{ flex: 1, minWidth: 0 }}>
                        <ConnectionEnvironmentRow
                          presentation={presentation}
                          expanded={false}
                          opensDetails
                          onToggle={() => props.onOpenEnvironment(envId)}
                        />
                      </View>
                      {unified.length > 1 ? (
                        <View
                          layout={{
                            flexDirection: "row",
                            alignItems: "center",
                            paddingRight: 10,
                            gap: 2,
                          }}
                        >
                          <Pressable
                            onPress={() => {
                              if (index > 0) moveEnvironment(orderedIds, envId, -1);
                            }}
                            layout={{
                              width: 28,
                              height: 28,
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Icon
                              name="chevron.up"
                              size={12}
                              color={index > 0 ? theme.secondary : theme.tertiary}
                            />
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              if (index < unified.length - 1) moveEnvironment(orderedIds, envId, 1);
                            }}
                            layout={{
                              width: 28,
                              height: 28,
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Icon
                              name="chevron.down"
                              size={12}
                              color={index < unified.length - 1 ? theme.secondary : theme.tertiary}
                            />
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  </Fragment>
                );
              })}
            </View>
          )}
          <CloudEnvironmentRows connected={[]} onOpenEnvironment={props.onOpenEnvironment} />
        </>
      ) : (
        <View layout={{ gap: 14 }}>
          <View
            layout={{ alignItems: "center", padding: 16 }}
            style={{ background: theme.groupedCard, cornerRadius: 24 }}
          >
            <View layout={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View
                layout={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
                style={{ background: `${theme.primary}24`, cornerRadius: 12 }}
              >
                <Icon name="iphone" size={18} color={theme.primary} />
              </View>
              <View>
                <Text fontSize={16} fontWeight="bold" color={theme.foreground}>
                  {m(msg("This device"))}
                </Text>
                <Text fontSize={12} color={theme.secondary}>
                  {m(
                    msg`${plural(
                      { count: activeCount },
                      {
                        one: part`${{ count: activeCount }} active route`,
                        other: part`${{ count: activeCount }} active routes`,
                      },
                    )}`,
                  )}
                </Text>
              </View>
            </View>
          </View>

          <NitroTopologyChannel
            title={m(msg("Direct & Tailscale"))}
            icon="wifi"
            items={direct}
            aliases={prefs.aliases}
            emptyText={m(msg("No direct LAN or Tailscale machines configured."))}
            onOpenEnvironment={props.onOpenEnvironment}
          />
          <NitroTopologyChannel
            // oxlint-disable-next-line t3code/no-untranslated-copy -- product service name
            title="T3 Connect Relay"
            icon="cloud"
            items={relay}
            aliases={prefs.aliases}
            emptyText={m(msg("No cloud relay machines linked."))}
            onOpenEnvironment={props.onOpenEnvironment}
          />
        </View>
      )}
    </View>
  );
}

function NitroTopologyChannel(props: {
  readonly title: string;
  readonly icon: string;
  readonly items: ReadonlyArray<EnvironmentPresentation>;
  readonly aliases: Readonly<Record<string, string>> | undefined;
  readonly emptyText: string;
  readonly onOpenEnvironment: (environmentId: EnvironmentId) => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const onlineCount = props.items.filter(
    (item) => item.entry.enabled && item.connection.phase === "connected",
  ).length;

  return (
    <View
      layout={{ gap: 12, padding: 16 }}
      style={{ background: theme.groupedCard, cornerRadius: 24 }}
    >
      <View
        layout={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
      >
        <View layout={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon name={props.icon} size={15} color={theme.icon} />
          <Text fontSize={14} fontWeight="bold" color={theme.foreground}>
            {props.title}
          </Text>
        </View>
        <Text fontSize={12} color={theme.secondary}>
          {`${onlineCount}/${props.items.length}`}
        </Text>
      </View>
      {props.items.length === 0 ? (
        <Text fontSize={12} color={theme.secondary}>
          {props.emptyText}
        </Text>
      ) : (
        <View layout={{ gap: 8 }}>
          {props.items.map((item) => {
            const envId = item.entry.target.environmentId;
            const label =
              props.aliases?.[envId] ??
              item.serverConfig?.environment.label ??
              item.entry.target.label ??
              envId;
            const status = !item.entry.enabled
              ? m(msg("Paused"))
              : item.connection.phase === "connected"
                ? m(msg("Connected"))
                : item.connection.phase === "connecting" || item.connection.phase === "reconnecting"
                  ? m(msg("Connecting…"))
                  : m(msg("Offline"));
            return (
              <Pressable
                key={envId}
                onPress={() => props.onOpenEnvironment(envId)}
                layout={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingLeft: 14,
                  paddingRight: 14,
                  paddingTop: 10,
                  paddingBottom: 10,
                }}
                style={{ background: theme.subtle, cornerRadius: 14 }}
              >
                <Text
                  fontSize={14}
                  fontWeight="medium"
                  color={theme.foreground}
                  numberOfLines={1}
                  layout={{ flex: 1, marginRight: 8 }}
                >
                  {label}
                </Text>
                <View layout={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text fontSize={12} color={theme.secondary}>
                    {status}
                  </Text>
                  <Icon name="chevron.right" size={11} color={theme.tertiary} />
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
