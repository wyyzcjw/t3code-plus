import {
  EnvironmentId,
  UsageLimitSourceId,
  ProviderDriverKind,
  ProviderInstanceId,
  type ServerProvider,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import "~/index.css";

import { render } from "../../../test/render";
import { UsageLimitsPooled } from "./UsageLimitsPooled";

const checkedAt = "2026-10-25T16:00:00.000Z";

function provider(instanceId: string, displayName: string): ServerProvider {
  return {
    instanceId: ProviderInstanceId.make(instanceId),
    driver: ProviderDriverKind.make("codex"),
    displayName,
    enabled: true,
    installed: true,
    version: "0.164.0",
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt,
    models: [],
    slashCommands: [],
    skills: [],
  };
}

describe("UsageLimitsPooled account-first grouping", () => {
  it("groups multi-account limits by account and shows active reset countdowns", async () => {
    function account(instanceId: string, usedPercent: number, resetsAt: string): ServerProvider {
      return {
        ...provider(instanceId, instanceId),
        usageLimits: {
          checkedAt,
          windows: [
            {
              id: "weekly",
              label: "Weekly",
              kind: "weekly",
              windowDurationMins: 10080,
              usedPercent,
              resetsAt,
            },
          ],
        },
      };
    }
    const presentations = new Map([
      [
        EnvironmentId.make("desk"),
        {
          entry: { target: { label: "Desk" } },
          serverConfig: {
            providers: [
              account("Work", 20, "2026-10-25T17:00:00.000Z"),
              account("Personal", 60, "2026-10-25T18:00:00.000Z"),
            ],
          },
        },
      ],
    ]);
    await using screen = await render(
      <UsageLimitsPooled presentations={presentations} now={Date.parse("2026-10-25T17:30:00Z")} />,
    );
    await expect.element(screen.getByText("Work", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Personal", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("80%", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("40%", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("↻ in 30m")).toBeVisible();

    await expect.element(screen.getByText("Pace curve", { exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "Standard", exact: true }).click();
    await expect.element(screen.getByText("Pace curve", { exact: true })).not.toBeInTheDocument();
    await screen.getByRole("button", { name: "Compact", exact: true }).click();
    await screen.rerender(
      <UsageLimitsPooled presentations={presentations} now={Date.parse("2026-10-25T18:00:00Z")} />,
    );
    await expect.element(screen.getByText("↻ in 30m")).not.toBeInTheDocument();
  });
});

it("keeps balance-only Magpie sources visible in both layouts", async () => {
  const presentations = new Map([
    [
      EnvironmentId.make("desk"),
      {
        entry: { target: { label: "Desk" } },
        serverConfig: {
          providers: [],
          usageLimitSources: [
            {
              id: UsageLimitSourceId.make("plus-magpie-auto"),
              kind: "http" as const,
              label: "Magpie",
              checkedAt,
              accounts: [],
              quotaAccounts: [{ id: "balance", label: "Prepaid · $7", windows: [] }],
            },
          ],
        },
      },
    ],
  ]);
  await using screen = await render(
    <UsageLimitsPooled presentations={presentations} now={Date.parse(checkedAt)} />,
  );
  await expect.element(screen.getByText("Prepaid · $7")).toBeVisible();
  await expect.element(screen.getByText(/No accounts reported/)).not.toBeInTheDocument();
  await screen.getByRole("button", { name: "Standard", exact: true }).click();
  await expect.element(screen.getByText("Prepaid · $7")).toBeVisible();
});
