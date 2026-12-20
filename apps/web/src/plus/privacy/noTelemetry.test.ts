import { assert, it } from "@effect/vitest";

import { parseNoTelemetry } from "./parse";
import { getPrivacyStatus, PRIVACY_LAYERS } from "./status";

it("defaults on unless explicitly disabled", () => {
  assert.isTrue(parseNoTelemetry(undefined));
  assert.isTrue(parseNoTelemetry({}));
  assert.isFalse(parseNoTelemetry({ "plus.privacy.noTelemetry": false }));
});

it("status lists five layers following the switch", () => {
  assert.strictEqual(PRIVACY_LAYERS.length, 5);
  const on = getPrivacyStatus({});
  assert.isTrue(on.enabled);
  assert.isTrue(on.layers.every((layer) => layer.active));
  const off = getPrivacyStatus({ "plus.privacy.noTelemetry": false });
  assert.isFalse(off.enabled);
  assert.isTrue(off.layers.every((layer) => !layer.active));
});
