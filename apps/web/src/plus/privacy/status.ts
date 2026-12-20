import { msg, type Msg } from "gt-react";

import { parseNoTelemetry } from "./parse";

// Read-only five-layer status for the Plus settings panel; describes state
// from the switch value only, without probing at runtime.
export interface PrivacyLayerStatus {
  readonly id: "server-analytics" | "relay-tracing" | "web-traces" | "desktop" | "settings";
  readonly label: string | Msg;
  readonly activeWhenEnabled: boolean;
  readonly description: string | Msg;
}

export const PRIVACY_LAYERS: ReadonlyArray<PrivacyLayerStatus> = [
  {
    id: "server-analytics",
    label: msg("Server analytics"),
    activeWhenEnabled: true,
    description: msg(
      "Analytics record, flush and owner reporting are no-ops; no anonymous identity is read or generated, and no local account files are read.",
    ),
  },
  {
    id: "relay-tracing",
    label: msg("Relay tracing"),
    activeWhenEnabled: true,
    description: msg(
      "Server and desktop relay tracing is off; clients learn this via relayTracingAllowed.",
    ),
  },
  {
    id: "web-traces",
    label: msg("Web trace export"),
    activeWhenEnabled: true,
    description: msg("Browser traces are no longer exported to the server OTLP/Axiom channel."),
  },
  {
    id: "desktop",
    label: msg("Desktop blocking"),
    activeWhenEnabled: true,
    description: msg(
      "The main process sets T3CODE_TELEMETRY_ENABLED=false and T3CODE_OTEL_SDK_DISABLED=true, and blocks posthog, ingest.t3.codes, axiom and clerk-telemetry domains.",
    ),
  },
  {
    id: "settings",
    label: msg("Settings status"),
    activeWhenEnabled: true,
    description: msg("This list is read-only; the switch applies as one group after restart."),
  },
];

export interface PrivacyStatus {
  readonly switchId: "plus.privacy.noTelemetry";
  readonly enabled: boolean;
  readonly requiresRestart: true;
  readonly layers: ReadonlyArray<PrivacyLayerStatus & { readonly active: boolean }>;
}

export function getPrivacyStatus(plusRecord: unknown): PrivacyStatus {
  const enabled = parseNoTelemetry(plusRecord);
  return {
    switchId: "plus.privacy.noTelemetry",
    enabled,
    requiresRestart: true,
    layers: PRIVACY_LAYERS.map((layer) => ({
      ...layer,
      active: enabled && layer.activeWhenEnabled,
    })),
  };
}
