import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import type { RepositoryIdentity } from "@t3tools/contracts/environment";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import {
  assistantCitationExcerpt,
  buildStandaloneCitationInsertion,
  formatCircledOrdinal,
} from "./citationRows.ts";
import {
  moveProviderInstanceOrder,
  PLUS_PROVIDER_ORDER_STORAGE_KEY,
  readProviderInstanceOrder,
  sortByProviderInstanceOrder,
} from "./providerOrder.ts";
import {
  matchProjectsByRepositoryIdentity,
  repositoryIdentityKeysOf,
} from "./repositoryIdentityMatch.ts";
import {
  computeEnvironmentUsageShares,
  isExclusiveFilterItemChecked,
  toggleExclusiveFromAll,
  toggleExclusiveProviderFilter,
} from "./usageFilter.ts";

describe("T21 citationRows", () => {
  it("formats circled ordinals for 1..20 and falls back cleanly beyond 20", () => {
    expect(formatCircledOrdinal(1)).toBe("①");
    expect(formatCircledOrdinal(3)).toBe("③");
    expect(formatCircledOrdinal(20)).toBe("⑳");
    expect(formatCircledOrdinal(21)).toBe("(21)");
  });

  it("excerpts raw quoted text without letting comments overwrite it", () => {
    const citation: AssistantCitation = {
      version: 1,
      environmentId: EnvironmentId.make("env-1"),
      threadId: ThreadId.make("thread-1"),
      messageId: MessageId.make("msg-1"),
      text: "First   line\nsecond line",
      comment: "User comment should not replace excerpt",
      start: 0,
      end: 24,
      prefix: "",
      suffix: "",
    };
    expect(assistantCitationExcerpt(citation)).toBe("First line second line");
  });

  it("places citations on a new line when preceding text exists and records trimmed spaces", () => {
    const result = buildStandaloneCitationInsertion({
      text: "Please check this   ",
      caret: 20,
      token: "[CIT]",
    });
    expect(result).toEqual({
      text: "Please check this\n[CIT]",
      caret: 23,
      insertedLeadingNewline: true,
      trimmedTrailingSpaces: "   ",
    });

    const emptyLine = buildStandaloneCitationInsertion({
      text: "Line 1\n",
      caret: 7,
      token: "[CIT]",
    });
    expect(emptyLine).toEqual({
      text: "Line 1\n[CIT]",
      caret: 12,
      insertedLeadingNewline: false,
      trimmedTrailingSpaces: "",
    });
  });
});

describe("T22 usageFilter", () => {
  it("implements exclusive-from-All multi-select semantics", () => {
    const all = ["a", "b", "c"] as const;
    expect(isExclusiveFilterItemChecked(null, "a")).toBe(false);
    const step1 = toggleExclusiveFromAll(null, "a", all);
    expect([...(step1 ?? [])]).toEqual(["a"]);
    expect(isExclusiveFilterItemChecked(step1, "a")).toBe(true);
    const step2 = toggleExclusiveFromAll(step1, "b", all);
    expect([...(step2 ?? [])]).toEqual(["a", "b"]);
    const step3 = toggleExclusiveFromAll(step2, "c", all);
    expect(step3).toBeNull();
    const step4 = toggleExclusiveFromAll(step1, "a", all);
    expect(step4).toBeNull();
  });

  it("maps exclusive-from-All semantics onto hiddenProviders", () => {
    const providers = ["codex", "claude", "cursor"] as const;
    const onlyCodexHidden = toggleExclusiveProviderFilter(new Set(), "codex", providers);
    expect(onlyCodexHidden).toEqual(["claude", "cursor"]);
    const codexAndClaude = toggleExclusiveProviderFilter(
      new Set(onlyCodexHidden),
      "claude",
      providers,
    );
    expect(codexAndClaude).toEqual(["cursor"]);
    const backToAll = toggleExclusiveProviderFilter(new Set(codexAndClaude), "cursor", providers);
    expect(backToAll).toEqual([]);
  });

  it("computes per-environment shares only when 2+ environments contribute", () => {
    expect(
      computeEnvironmentUsageShares(
        [{ environmentId: "e1", label: "Mac", totalTokens: 100, costUsd: 1 }],
        "tokens",
      ),
    ).toEqual([]);
    const shares = computeEnvironmentUsageShares(
      [
        { environmentId: "e1", label: "Mac", totalTokens: 300, costUsd: 3 },
        { environmentId: "e2", label: "Linux", totalTokens: 100, costUsd: 1 },
      ],
      "tokens",
    );
    expect(shares.map((entry) => [entry.label, entry.share])).toEqual([
      ["Mac", 0.75],
      ["Linux", 0.25],
    ]);
  });
});

describe("T24 providerOrder", () => {
  it("reads, sorts, and reorders provider instance IDs cleanly", () => {
    const order = readProviderInstanceOrder({
      [PLUS_PROVIDER_ORDER_STORAGE_KEY]: ["claude", "codex", "claude", ""],
    });
    expect(order).toEqual(["claude", "codex"]);
    expect(
      sortByProviderInstanceOrder(["codex", "antigravity", "claude"], (id) => id, order),
    ).toEqual(["claude", "codex", "antigravity"]);
    expect(moveProviderInstanceOrder(["codex", "claude", "cursor"], order, "codex", "up")).toEqual([
      "codex",
      "claude",
      "cursor",
    ]);
  });
});

describe("T25 repositoryIdentityMatch", () => {
  const makeIdentity = (
    canonicalKey: string,
    remoteKeys?: readonly string[],
    originCanonicalKey?: string,
  ): RepositoryIdentity => ({
    canonicalKey,
    locator: {
      source: "git-remote",
      remoteName: "origin",
      remoteUrl: `https://${canonicalKey}.git`,
    },
    ...(originCanonicalKey ? { origin: { canonicalKey: originCanonicalKey } } : {}),
    ...(remoteKeys ? { remoteKeys } : {}),
  });

  it("matches exact repositoryGroupingKeyOf first to avoid upstream/fork ambiguity", () => {
    const upstream = {
      id: "upstream",
      repositoryIdentity: makeIdentity("github.com/org/repo", ["github.com/me/repo"]),
    };
    const fork = {
      id: "fork",
      repositoryIdentity: makeIdentity("github.com/me/repo", ["github.com/org/repo"]),
    };
    const target = makeIdentity("github.com/me/repo", ["github.com/org/repo"]);
    expect(matchProjectsByRepositoryIdentity([upstream, fork], target)).toEqual({
      kind: "exact",
      projects: [fork],
    });
  });

  it("suggests a mirror with a shared remote without automatically selecting it", () => {
    const mirror = {
      id: "mirror",
      repositoryIdentity: makeIdentity("gitlab.internal/team/app", ["github.com/team/app"]),
    };
    const target = makeIdentity("github.com/team/app");
    expect([...repositoryIdentityKeysOf(mirror.repositoryIdentity)]).toContain(
      "github.com/team/app",
    );
    expect(matchProjectsByRepositoryIdentity([mirror], target)).toEqual({
      kind: "related",
      projects: [mirror],
    });
    expect(matchProjectsByRepositoryIdentity([mirror], target, { multiRemote: false })).toEqual({
      kind: "none",
      projects: [],
    });
  });

  it("treats one or several forks that share only an upstream as choices", () => {
    const upstream = "github.com/org/app";
    const target = makeIdentity(upstream, undefined, "github.com/me/app");
    const other = { repositoryIdentity: makeIdentity(upstream, undefined, "github.com/other/app") };
    const sibling = {
      repositoryIdentity: makeIdentity(upstream, undefined, "github.com/team/app"),
    };
    for (const choices of [[other], [other, sibling]]) {
      expect(matchProjectsByRepositoryIdentity(choices, target)).toEqual({
        kind: "related",
        projects: choices,
      });
    }

    // A different primary on the peer does not obscure its identical origin.
    const exact = { repositoryIdentity: makeIdentity("github.com/me/app") };
    expect(matchProjectsByRepositoryIdentity([other, exact], target)).toEqual({
      kind: "exact",
      projects: [exact],
    });
  });

  it("compares only the untouched canonical key when multiRemote is off", () => {
    const target = makeIdentity("forge/org/Repo", ["forge/mirror/repo"], "forge/me/Repo");
    const upstreamMatch = { repositoryIdentity: makeIdentity(target.canonicalKey) };
    const candidates = [
      { repositoryIdentity: makeIdentity("forge/org/repo") },
      { repositoryIdentity: makeIdentity("forge/me/Repo") },
      { repositoryIdentity: makeIdentity("forge/mirror/repo") },
      { repositoryIdentity: null },
      upstreamMatch,
    ];
    expect(matchProjectsByRepositoryIdentity(candidates, target, { multiRemote: false })).toEqual({
      kind: "exact",
      projects: [upstreamMatch],
    });
  });
});
