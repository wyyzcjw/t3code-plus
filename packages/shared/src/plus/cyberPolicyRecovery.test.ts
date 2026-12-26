import type {
  CheckpointId,
  CheckpointScopeId,
  MessageId,
  RunId,
} from "@t3tools/contracts/baseSchemas";
import type { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import { describe, expect, it } from "vite-plus/test";

import {
  ANTIGRAVITY_PROBE_INTERVAL_KEY,
  findCyberPolicyRevertTarget,
  isCyberPolicyFailure,
  isPlusSenderNoteHidden,
  pickCyberPolicyFallbackModels,
  PLUS_HIDE_SENDER_NOTE_KEY,
  resolveAntigravityProbeIntervalMs,
} from "./cyberPolicyRecovery.ts";

const driver = (id: string) => id as ProviderDriverKind;
const instance = (id: string) => id as ProviderInstanceId;
const runId = (id: string) => id as RunId;
const msgId = (id: string) => id as MessageId;
const cpId = (id: string) => id as CheckpointId;
const scopeId = (id: string) => id as CheckpointScopeId;

function makeProvider(
  driverKind: string,
  id: string,
  models: ServerProvider["models"],
): ServerProvider {
  return {
    instanceId: instance(id),
    driver: driver(driverKind),
    displayName: id,
    enabled: true,
    installed: true,
    version: "1.0.0",
    status: "ready",
    checkedAt: "2026-12-21T10:00:00.000Z",
    auth: { status: "authenticated" },
    models,
    slashCommands: [],
    skills: [],
  };
}

describe("cyberPolicyRecovery", () => {
  it("detects cyberPolicy error code and message fallback without matching unrelated error codes", () => {
    expect(isCyberPolicyFailure({ errorCode: "cyberPolicy", errorMessage: "anything" })).toBe(true);
    expect(
      isCyberPolicyFailure({
        errorCode: null,
        errorMessage: "Output was flagged for possible cybersecurity risk.",
      }),
    ).toBe(true);
    expect(
      isCyberPolicyFailure({
        errorCode: "rateLimit",
        errorMessage: "flagged for possible cybersecurity risk",
      }),
    ).toBe(false);
  });

  it("excludes same-driver providers so continuation starts on a clean cross-provider session", () => {
    const providers: ServerProvider[] = [
      makeProvider("codex", "codex-a", [
        { slug: "gpt-5", name: "GPT-5", isCustom: false, capabilities: null },
        { slug: "gpt-5-mini", name: "GPT-5 Mini", isCustom: false, capabilities: null },
      ]),
      makeProvider("codex", "codex-b", [
        { slug: "gpt-5-pro", name: "GPT-5 Pro", isCustom: false, capabilities: null },
      ]),
      makeProvider("claudeAgent", "claude-main", [
        {
          slug: "claude-opus-4-6",
          name: "Claude Opus",
          isCustom: false,
          isDefault: true,
          capabilities: null,
        },
      ]),
      makeProvider("antigravity", "agy-main", [
        { slug: "gemini-4-carbon", name: "Gemini Carbon", isCustom: false, capabilities: null },
      ]),
    ];

    const picks = pickCyberPolicyFallbackModels({
      providers,
      currentSelection: { instanceId: instance("codex-a"), model: "gpt-5" },
    });

    expect(picks.map((entry) => entry.driver)).toEqual([
      driver("antigravity"),
      driver("claudeAgent"),
    ]);
    expect(picks.every((entry) => entry.isCrossProvider)).toBe(true);
  });

  it("selects only non-repository checkpoints before trailing flagged runs and restores user prompt", () => {
    const target = findCyberPolicyRevertTarget({
      runs: [
        { id: runId("r1"), ordinal: 1, status: "completed" },
        { id: runId("r2"), ordinal: 2, status: "failed" },
        { id: runId("r3"), ordinal: 3, status: "failed" },
      ],
      turnItems: [
        { runId: runId("r2"), type: "user_message", messageId: msgId("m2") },
        {
          runId: runId("r2"),
          type: "error",
          failure: { code: "cyberPolicy", message: "blocked" },
        },
        {
          runId: runId("r3"),
          type: "error",
          failure: { code: null, message: "Apply for Daybreak access" },
        },
      ],
      messages: [{ id: msgId("m2"), role: "user", text: "  audit auth flow  " }],
      checkpointScopes: [{ id: scopeId("root") }, { id: scopeId("repo"), repositoryPath: "/repo" }],
      checkpoints: [
        {
          id: cpId("cp-repo-1"),
          scopeId: scopeId("repo"),
          ordinalWithinScope: 1,
          appRunOrdinal: 1,
          status: "ready",
        },
        {
          id: cpId("cp-root-1"),
          scopeId: scopeId("root"),
          ordinalWithinScope: 1,
          appRunOrdinal: 1,
          conversationOnly: true,
          status: "ready",
        },
      ],
    });

    expect(target).toEqual({
      targetTurnCount: 1,
      checkpointId: cpId("cp-root-1"),
      scopeId: scopeId("root"),
      flaggedRunCount: 2,
      restorePrompt: "audit auth flow",
    });
  });

  it("restores upstream polling interval and sender note behavior when parent switches are off", () => {
    expect(
      resolveAntigravityProbeIntervalMs(
        {
          "plus.agent.recoveryAndSafety": false,
          [ANTIGRAVITY_PROBE_INTERVAL_KEY]: 240,
        },
        300_000,
      ),
    ).toBe(300_000);
    expect(
      resolveAntigravityProbeIntervalMs(
        {
          "plus.agent.recoveryAndSafety": true,
          [ANTIGRAVITY_PROBE_INTERVAL_KEY]: 120,
        },
        300_000,
      ),
    ).toBe(120 * 60_000);
    expect(
      isPlusSenderNoteHidden({
        "plus.workspace.safeThreadCleanup": false,
        [PLUS_HIDE_SENDER_NOTE_KEY]: true,
      }),
    ).toBe(false);
    expect(
      isPlusSenderNoteHidden({
        "plus.workspace.safeThreadCleanup": true,
        [PLUS_HIDE_SENDER_NOTE_KEY]: true,
      }),
    ).toBe(true);
  });
});
