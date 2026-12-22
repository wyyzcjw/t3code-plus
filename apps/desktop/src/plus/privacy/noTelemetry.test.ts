import { assert, it } from "@effect/vitest";

import {
  applyNoTelemetryEnv,
  isTelemetryBlockedHost,
  isTelemetryBlockedUrl,
  parseNoTelemetry,
  resolveServerSettingsPath,
} from "./noTelemetry.ts";

it("defaults on unless explicitly disabled", () => {
  assert.isTrue(parseNoTelemetry(undefined));
  assert.isTrue(parseNoTelemetry({ plus: {} }));
  assert.isFalse(parseNoTelemetry({ plus: { "plus.privacy.noTelemetry": false } }));
});

it("derives the server settings path like DesktopEnvironment", () => {
  assert.strictEqual(
    resolveServerSettingsPath({}, "/home/user"),
    "/home/user/.tplus/userdata/settings.json",
  );
  assert.strictEqual(
    resolveServerSettingsPath({ VITE_DEV_SERVER_URL: "http://localhost:5173" }, "/home/user"),
    "/home/user/.tplus/dev/settings.json",
  );
  assert.strictEqual(
    resolveServerSettingsPath(
      { T3CODE_HOME: "/data/t3", VITE_DEV_SERVER_URL: "http://localhost:5173" },
      "/home/user",
    ),
    "/data/t3/userdata/settings.json",
  );
});

it("writes env only when enabled", () => {
  const off: NodeJS.ProcessEnv = { T3CODE_TELEMETRY_ENABLED: "true" };
  applyNoTelemetryEnv(off, false);
  assert.strictEqual(off.T3CODE_TELEMETRY_ENABLED, "true");
  assert.isUndefined(off.T3CODE_OTEL_SDK_DISABLED);
  const on: NodeJS.ProcessEnv = { T3CODE_TELEMETRY_ENABLED: "true" };
  applyNoTelemetryEnv(on, true);
  assert.strictEqual(on.T3CODE_TELEMETRY_ENABLED, "false");
  assert.strictEqual(on.T3CODE_OTEL_SDK_DISABLED, "true");
});

it("blocks telemetry hosts and subdomains only", () => {
  assert.isTrue(isTelemetryBlockedHost("us.i.posthog.com"));
  assert.isTrue(isTelemetryBlockedHost("posthog.com"));
  assert.isTrue(isTelemetryBlockedHost("ingest.t3.codes"));
  assert.isTrue(isTelemetryBlockedHost("api.axiom.co"));
  assert.isTrue(isTelemetryBlockedHost("x.clerk-telemetry.com"));
  assert.isFalse(isTelemetryBlockedHost("notposthog.com"));
  assert.isFalse(isTelemetryBlockedHost("posthog.com.example.com"));
  assert.isFalse(isTelemetryBlockedHost("app.t3.codes"));
  assert.isTrue(isTelemetryBlockedUrl("https://eu.i.posthog.com/batch/"));
  assert.isFalse(isTelemetryBlockedUrl("not a url"));
});
