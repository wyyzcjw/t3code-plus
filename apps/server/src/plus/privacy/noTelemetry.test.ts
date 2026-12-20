import { assert, it } from "@effect/vitest";

import {
  noTelemetryEnabledSync,
  parseNoTelemetry,
  parseNoTelemetryJson,
  primeNoTelemetry,
} from "./noTelemetry.ts";

it("defaults to no-telemetry on unless explicitly disabled", () => {
  assert.isTrue(parseNoTelemetry(undefined));
  assert.isTrue(parseNoTelemetry(null));
  assert.isTrue(parseNoTelemetry({}));
  assert.isTrue(parseNoTelemetry({ plus: {} }));
  assert.isTrue(parseNoTelemetry({ plus: { "plus.privacy.noTelemetry": true } }));
  assert.isTrue(parseNoTelemetry({ plus: { "plus.privacy.noTelemetry": "false" } }));
  assert.isFalse(parseNoTelemetry({ plus: { "plus.privacy.noTelemetry": false } }));
});

it("parses settings.json text fail-closed", () => {
  assert.isTrue(parseNoTelemetryJson(""));
  assert.isTrue(parseNoTelemetryJson("not json"));
  assert.isFalse(parseNoTelemetryJson('{"plus":{"plus.privacy.noTelemetry":false}}'));
});

it("sync cache defaults on and follows prime", () => {
  primeNoTelemetry(true);
  assert.isTrue(noTelemetryEnabledSync());
  primeNoTelemetry(false);
  assert.isFalse(noTelemetryEnabledSync());
  primeNoTelemetry(true);
});
