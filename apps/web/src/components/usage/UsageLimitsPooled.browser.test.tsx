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

it("recommends the earliest eligible weekly reset and drops expired accounts", async () => {
  function entry(name: string, usedPercent: number, hour: number): ServerProvider {
    return {
      ...provider(name, name),
      usageLimits: {
        checkedAt,
        windows: [
          {
            id: "session",
            kind: "session",
            label: "Session",
            usedPercent: name === "Work" ? 87 : 20,
            windowDurationMins: 300,
          },
          {
            id: "weekly",
            kind: "weekly",
            label: "Weekly",
            usedPercent,
            windowDurationMins: 10080,
            resetsAt: "2026-10-25T" + hour + ":00:00Z",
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
            entry("Personal", 20, 19),
            entry("Reserve", 90, 17),
            entry("Office", 60, 18),
            entry("Work", 40, 18),
          ],
        },
      },
    ],
  ]);
  const view = (now: number) => <UsageLimitsPooled presentations={presentations} now={now} />;
  await using screen = await render(view(Date.parse(checkedAt)));
  await screen.getByRole("button", { name: "By account" }).click();
  await expect.element(screen.getByText("Recommended")).toBeVisible();
  expect(screen.getByText("Recommended").element().parentElement?.textContent).toContain("Work");
  await screen.rerender(view(Date.parse("2026-10-25T18:00:00Z")));
  expect(screen.getByText("Recommended").element().parentElement?.textContent).toContain(
    "Personal",
  );
  await screen.getByRole("button", { name: "Standard" }).click();
  await expect.element(screen.getByText("Recommended")).not.toBeInTheDocument();
});
