import { RegistryContext } from "@effect/atom-react";
import { usageSummaryInput } from "@t3tools/client-runtime/state/usage";
import { AuthDiagnosticsReadScope } from "@t3tools/contracts/auth";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  USAGE_CONTRACT_VERSION,
  UsageDay,
  type UsageSummary,
  type UsageSummaryInput,
} from "@t3tools/contracts/usage";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { GTProvider } from "gt-react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";

import { environmentPresentations } from "./presentation";
import { serverEnvironment } from "./server";
import { environmentSession } from "./session";
import { useUsage } from "./usage";

const envId = EnvironmentId.make("primary");

function makeWindow(): UsageSummaryInput {
  return {
    sinceDay: UsageDay.make("2026-12-15"),
    untilDay: UsageDay.make("2026-12-21"),
    timeZone: "UTC",
    resolution: "day",
  };
}

const baseSummary: UsageSummary = {
  sinceDay: UsageDay.make("2026-12-15"),
  untilDay: UsageDay.make("2026-12-21"),
  timeZone: "UTC",
  contractVersion: USAGE_CONTRACT_VERSION,
  readAt: "2026-12-21T01:00:00Z",
  buckets: [],
  sources: [],
  pricing: { status: "fresh", source: "test", fetchedAt: null, knownModels: 1 },
  scanDurationMs: 1,
};

function FreshWindowUsageReader() {
  // Mirrors callers like usePlusUsage that construct a fresh window object per render.
  const usage = useUsage(makeWindow());
  const answeredCount = usage.selectedEnvironments.filter(
    (environment) => environment.summary !== null,
  ).length;
  return (
    <div
      data-answered={String(answeredCount)}
      data-pending={String(usage.isPending)}
      data-shown={String(usage.shown !== null)}
    >
      {usage.selectedEnvironments.length}
    </div>
  );
}

it("does not loop during render when an answered usage window is recreated each render", () => {
  const summaryAtom = serverEnvironment.usageSummary({
    environmentId: envId,
    input: usageSummaryInput(makeWindow(), undefined),
  });
  const registry = AtomRegistry.make({
    initialValues: [
      Atom.initialValue(
        environmentPresentations.presentationsAtom,
        new Map([
          [
            envId,
            {
              entry: { target: { label: "Local" }, pinned: false },
              connection: { phase: "connected" },
            } as never,
          ],
        ]),
      ),
      Atom.initialValue(
        environmentSession.sessionStateAtom(envId),
        AsyncResult.success({
          authenticated: true,
          scopes: [AuthDiagnosticsReadScope],
        } as never),
      ),
      Atom.initialValue(serverEnvironment.usageModelFilterAtom(envId), undefined),
      Atom.initialValue(summaryAtom, AsyncResult.success(baseSummary)),
    ],
  });
  try {
    const html = renderToStaticMarkup(
      <RegistryContext.Provider value={registry}>
        <GTProvider locale="en">
          <FreshWindowUsageReader />
        </GTProvider>
      </RegistryContext.Provider>,
    );
    expect(html).toContain('data-answered="1"');
    expect(html).toContain('data-pending="false"');
    expect(html).toContain('data-shown="true"');
  } finally {
    registry.dispose();
  }
});
