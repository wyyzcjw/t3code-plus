import * as Atom from "effect/reactivity/Atom";
import { useMobileEnvironmentPrefs } from "../mobileEnvironmentPrefs";
import { RegistryContext, useAtomValue } from "@effect/atom-react";
import {
  connectionRouteAddress,
  connectionRouteId,
  connectionRouteKind,
  connectionRouteLabelText,
  connectionRoutes,
} from "@t3tools/client-runtime/connection";
import { offersLinkedEnvironments } from "@t3tools/client-runtime/link-request";
import { AuthAccessWriteScope, AuthAccessReadScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { resolveEnvironmentMachineKind } from "@t3tools/contracts/server";
import { useFocusEffect } from "@react-navigation/native";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";
import { useMessages } from "gt-react-native";
import { useCallback, useContext } from "react";
import { AppState } from "react-native";

import { useNowMinuteMs } from "../../../lib/clock";
import { useEnvironments } from "../../../state/environments";
import { peerLinkEnvironment } from "../../../state/peerLinks";
import { environmentSession, useEnvironmentsWithScope } from "../../../state/session";
import { useConnectionController } from "../../../features/connection/useConnectionController";
import {
  buildMobileEnvironmentMapModel,
  type MobileEnvironmentMapModel,
  type MobileMapHostInput,
  type MobileMapOfferedHost,
} from "./mobileEnvironmentsMap.logic";

const preparedConnectionsAtom = Atom.family((idsKey: string) =>
  Atom.make((get) => {
    const ids = idsKey === "" ? [] : (idsKey.split("\n") as Array<EnvironmentId>);
    return ids.map((environmentId) =>
      get(environmentSession.preparedConnectionValueAtom(environmentId)),
    );
  }).pipe(Atom.withLabel(`mobile:prepared-connections:${idsKey}`)),
);
const peerLinkListsAtom = Atom.family((idsKey: string) =>
  Atom.make((get) => {
    const ids = idsKey === "" ? [] : (idsKey.split("\n") as Array<EnvironmentId>);
    return ids.map((environmentId) => get(peerLinkEnvironment.list({ environmentId, input: {} })));
  }).pipe(Atom.withLabel(`mobile:peer-links:lists:${idsKey}`)),
);
function useRefreshPeerLinks(peerHostIdsKey: string) {
  const registry = useContext(RegistryContext);
  useFocusEffect(
    useCallback(() => {
      const refreshLinks = () => {
        if (!peerHostIdsKey) return;
        for (const environmentId of peerHostIdsKey.split("\n") as EnvironmentId[]) {
          const atom = peerLinkEnvironment.list({ environmentId, input: {} });
          if (!registry.get(atom).waiting) {
            registry.refresh(atom);
          }
        }
      };
      refreshLinks();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") refreshLinks();
      });
      return () => subscription.remove();
    }, [peerHostIdsKey, registry]),
  );
}

export function useMobileEnvironmentMap(): {
  readonly model: MobileEnvironmentMapModel;
  readonly connectOffered: (environmentId: MobileMapOfferedHost["environmentId"]) => void;
} {
  const m = useMessages();
  const { environments } = useEnvironments();
  const { prefs } = useMobileEnvironmentPrefs();
  const supported = environments.filter(
    (e) => e.connection.phase === "connected" && offersLinkedEnvironments(e.serverConfig),
  );
  const readable = useEnvironmentsWithScope(supported, AuthAccessReadScope);
  const peerHosts = supported.filter((e) => readable.has(e.environmentId));
  const controller = useConnectionController();
  const nowMinuteMs = useNowMinuteMs();

  const envIdsKey = environments.map((environment) => environment.environmentId).join("\n");
  const peerHostIdsKey = peerHosts.map((host) => host.environmentId).join("\n");

  const prepared = useAtomValue(preparedConnectionsAtom(envIdsKey));
  const peerLists = useAtomValue(peerLinkListsAtom(peerHostIdsKey));
  const writable = useEnvironmentsWithScope(environments, AuthAccessWriteScope);

  useRefreshPeerLinks(peerHostIdsKey);

  const peerListByHost = new Map(
    peerHosts.map((host, index) => [host.environmentId, peerLists[index]] as const),
  );

  const hostInputs: MobileMapHostInput[] = environments.map((environment, index) => {
    const connected = environment.connection.phase === "connected";
    const active = connected ? Option.getOrNull(prepared[index] ?? Option.none()) : null;
    const listResult = peerListByHost.get(environment.environmentId);
    const outgoingLinks =
      listResult !== undefined && listResult._tag === "Success" ? listResult.value.links : [];
    const offersLinks = offersLinkedEnvironments(environment.serverConfig);

    return {
      environmentId: environment.environmentId,
      label: prefs.aliases?.[environment.environmentId] ?? environment.label,

      machine: resolveEnvironmentMachineKind(environment.serverConfig),
      phase: environment.connection.phase,
      enabled: environment.entry.enabled,
      isRelayManaged: environment.relayManaged,
      serverVersion: environment.serverConfig?.environment.serverVersion ?? null,
      routes: connectionRoutes(environment.entry).map((route) => ({
        id: connectionRouteId(route.target),
        kind: connectionRouteKind(route),
        label: connectionRouteLabelText(route, m),
        address: connectionRouteAddress(route),
      })),
      activeRouteId: active === null ? null : connectionRouteId(active.target),
      refusedRouteIds: environment.refusedRouteIds,
      canLink: connected && offersLinks && writable.has(environment.environmentId),
      outgoingLinks,
    };
  });

  const offeredViewsById = new Map(
    controller.availableRelayEnvironments.map(
      (entry) => [entry.environment.environmentId, entry] as const,
    ),
  );
  const offered: MobileMapOfferedHost[] = controller.availableRelayEnvironments.map((entry) => ({
    environmentId: entry.environment.environmentId,
    label: entry.status?.descriptor?.label ?? entry.environment.label,
    machine: resolveEnvironmentMachineKind(
      entry.status?.descriptor === undefined ? null : { environment: entry.status.descriptor },
    ),
    availability: entry.availability,
  }));

  const model = buildMobileEnvironmentMapModel({
    hosts: hostInputs,
    offered,
    now: DateTime.makeUnsafe(nowMinuteMs),
  });

  const connectOffered = (environmentId: MobileMapOfferedHost["environmentId"]) => {
    const entry = offeredViewsById.get(environmentId);
    if (entry) {
      void controller.connectRelayEnvironment(entry.environment);
    }
  };

  return {
    model,
    connectOffered,
  };
}
