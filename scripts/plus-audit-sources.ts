#!/usr/bin/env node
// oxlint-disable effecttsgo/node-builtin-import effecttsgo/global-fetch effecttsgo/global-console effecttsgo/global-date -- runs standalone in GitHub Actions without pnpm install.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";

export interface PlusSourceBaseline {
  readonly repo: string;
  readonly group: string;
  readonly features: ReadonlyArray<string>;
  readonly releaseTag?: string;
  readonly commitSha: string;
  readonly targetUpstream?: string;
  readonly ignoredCommits: ReadonlyArray<string>;
}

export interface PlusBaselines {
  readonly schemaVersion: number;
  readonly updatedAt: string;
  readonly releaseVersion: string;
  readonly upstream: {
    readonly repo: string;
    readonly stableTag: string;
    readonly anchorBranch: string;
  };
  readonly sources: {
    readonly enhancer: PlusSourceBaseline;
    readonly t4code: PlusSourceBaseline;
  };
  readonly excludedRepos: ReadonlyArray<string>;
  readonly rejectedPatterns: ReadonlyArray<{ readonly id: string; readonly reason: string }>;
  readonly deferredItems: ReadonlyArray<{
    readonly id: string;
    readonly source: string;
    readonly title: string;
    readonly unblockCondition: string;
  }>;
}

export interface AuditCommitSummary {
  readonly sha: string;
  readonly fullSha: string;
  readonly date: string;
  readonly subject: string;
}

export interface AuditReport {
  readonly auditedAt: string;
  readonly hasUpdates: boolean;
  readonly upstream: {
    readonly repo: string;
    readonly baselineTag: string;
    readonly latestStableTag: string | null;
    readonly hasNewStable: boolean;
    readonly error?: string;
  };
  readonly enhancer: {
    readonly repo: string;
    readonly baselineTag: string | null;
    readonly latestReleaseTag: string | null;
    readonly baselineSha: string;
    readonly newCommits: ReadonlyArray<AuditCommitSummary>;
    readonly hasUpdates: boolean;
    readonly error?: string;
  };
  readonly t4code: {
    readonly repo: string;
    readonly baselineSha: string;
    readonly newCommits: ReadonlyArray<AuditCommitSummary>;
    readonly hasUpdates: boolean;
    readonly error?: string;
  };
  readonly deferredCount: number;
}

const STABLE_TAG_PATTERN = /^v\d+\.\d+\.\d+$/;

export function isStableReleaseTag(tag: string): boolean {
  return STABLE_TAG_PATTERN.test(tag.trim());
}

export function compareSemverTag(left: string, right: string): number {
  const parse = (tag: string) =>
    tag
      .replace(/^v/, "")
      .split(".")
      .map((part) => Number(part));
  const a = parse(left);
  const b = parse(right);
  for (let i = 0; i < 3; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function pickLatestStableTag(tags: ReadonlyArray<string>): string | null {
  const stable = tags.filter(isStableReleaseTag);
  if (stable.length === 0) return null;
  return [...stable].sort((left, right) => compareSemverTag(right, left))[0] ?? null;
}

interface GitHubRelease {
  readonly tag_name: string;
  readonly prerelease: boolean;
  readonly draft: boolean;
}

export async function readLatestStableRelease(
  readPage: (page: number, perPage: number) => Promise<ReadonlyArray<GitHubRelease>>,
): Promise<string> {
  const perPage = 100;
  const maxPages = 100;
  let best: string | null = null;
  // Releases are ordered by creation, not semver: a backport can precede a newer stable.
  for (let page = 1; page <= maxPages; page += 1) {
    const releases = await readPage(page, perPage);
    const pageBest = pickLatestStableTag(
      releases.filter((release) => !release.draft && !release.prerelease).map((r) => r.tag_name),
    );
    if (pageBest !== null && (best === null || compareSemverTag(pageBest, best) > 0)) {
      best = pageBest;
    }
    if (releases.length < perPage) {
      if (best === null) throw new Error("No published stable vX.Y.Z release found");
      return best;
    }
  }
  throw new Error(`Stable-release scan hit the ${maxPages}-page limit before reaching the end`);
}

export function filterIgnoredCommits(
  commits: ReadonlyArray<AuditCommitSummary>,
  ignoredCommits: ReadonlyArray<string>,
): ReadonlyArray<AuditCommitSummary> {
  if (ignoredCommits.length === 0) return commits;
  const ignoredLower = ignoredCommits.map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  return commits.filter(
    (commit) =>
      !ignoredLower.some(
        (ignored) =>
          commit.fullSha.toLowerCase().startsWith(ignored) ||
          commit.sha.toLowerCase().startsWith(ignored),
      ),
  );
}

export function readPlusBaselines(filePath = "docs/plus/baselines.json"): PlusBaselines {
  const raw = NodeFS.readFileSync(filePath, "utf8");
  const parsed: unknown = JSON.parse(raw);
  if (parsed === null || typeof parsed !== "object") {
    throw new Error(`Invalid baselines JSON in ${filePath}`);
  }
  return parsed as PlusBaselines;
}

function resolveGitHubToken(): string | undefined {
  const fromEnv = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  try {
    const token = NodeChildProcess.execFileSync("gh", ["auth", "token"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return token || undefined;
  } catch {
    return undefined;
  }
}

async function fetchGitHubJson<T>(url: string, token: string | undefined): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "tplus-code-upstream-audit",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status} for ${url}`);
  }
  return (await response.json()) as T;
}

interface GitHubCommitItem {
  readonly sha: string;
  readonly commit: {
    readonly message: string;
    readonly author?: { readonly date?: string };
    readonly committer?: { readonly date?: string };
  };
}

function toCommitSummary(item: GitHubCommitItem): AuditCommitSummary {
  const dateRaw = item.commit.author?.date ?? item.commit.committer?.date ?? "";
  return {
    sha: item.sha.slice(0, 8),
    fullSha: item.sha,
    date: dateRaw.slice(0, 10) || "unknown",
    subject: (item.commit.message.split("\n")[0] ?? "").trim(),
  };
}

async function fetchCompareCommits(
  repo: string,
  baseSha: string,
  ignoredCommits: ReadonlyArray<string>,
  token: string | undefined,
): Promise<ReadonlyArray<AuditCommitSummary>> {
  const data = await fetchGitHubJson<{ readonly commits?: ReadonlyArray<GitHubCommitItem> }>(
    `https://api.github.com/repos/${repo}/compare/${encodeURIComponent(baseSha)}...HEAD`,
    token,
  );
  const commits = (data.commits ?? []).map(toCommitSummary);
  return filterIgnoredCommits(commits, ignoredCommits);
}

export async function runDualSourceAudit(
  baselinesPath = "docs/plus/baselines.json",
): Promise<AuditReport> {
  const baselines = readPlusBaselines(baselinesPath);
  const token = resolveGitHubToken();
  const auditedAt = new Date().toISOString();

  let latestStableTag: string | null = null;
  let upstreamError: string | undefined;
  try {
    latestStableTag = await readLatestStableRelease((page, perPage) =>
      fetchGitHubJson<ReadonlyArray<GitHubRelease>>(
        `https://api.github.com/repos/${baselines.upstream.repo}/releases?per_page=${perPage}&page=${page}`,
        token,
      ),
    );
  } catch (error) {
    upstreamError = error instanceof Error ? error.message : String(error);
  }
  const hasNewStable =
    latestStableTag !== null && compareSemverTag(latestStableTag, baselines.upstream.stableTag) > 0;

  let enhancerLatestRelease: string | null = null;
  let enhancerCommits: ReadonlyArray<AuditCommitSummary> = [];
  let enhancerError: string | undefined;
  try {
    const releases = await fetchGitHubJson<
      ReadonlyArray<{ readonly tag_name: string; readonly draft?: boolean }>
    >(
      `https://api.github.com/repos/${baselines.sources.enhancer.repo}/releases?per_page=10`,
      token,
    );
    enhancerLatestRelease = releases.find((release) => !release.draft)?.tag_name ?? null;
    enhancerCommits = await fetchCompareCommits(
      baselines.sources.enhancer.repo,
      baselines.sources.enhancer.commitSha,
      baselines.sources.enhancer.ignoredCommits,
      token,
    );
  } catch (error) {
    enhancerError = error instanceof Error ? error.message : String(error);
  }
  const enhancerHasUpdates =
    (enhancerLatestRelease !== null &&
      enhancerLatestRelease !== (baselines.sources.enhancer.releaseTag ?? null)) ||
    enhancerCommits.length > 0;

  let t4Commits: ReadonlyArray<AuditCommitSummary> = [];
  let t4Error: string | undefined;
  try {
    t4Commits = await fetchCompareCommits(
      baselines.sources.t4code.repo,
      baselines.sources.t4code.commitSha,
      baselines.sources.t4code.ignoredCommits,
      token,
    );
  } catch (error) {
    t4Error = error instanceof Error ? error.message : String(error);
  }
  const t4HasUpdates = t4Commits.length > 0;

  return {
    auditedAt,
    hasUpdates: hasNewStable || enhancerHasUpdates || t4HasUpdates,
    upstream: {
      repo: baselines.upstream.repo,
      baselineTag: baselines.upstream.stableTag,
      latestStableTag,
      hasNewStable,
      ...(upstreamError ? { error: upstreamError } : {}),
    },
    enhancer: {
      repo: baselines.sources.enhancer.repo,
      baselineTag: baselines.sources.enhancer.releaseTag ?? null,
      latestReleaseTag: enhancerLatestRelease,
      baselineSha: baselines.sources.enhancer.commitSha.slice(0, 8),
      newCommits: enhancerCommits,
      hasUpdates: enhancerHasUpdates,
      ...(enhancerError ? { error: enhancerError } : {}),
    },
    t4code: {
      repo: baselines.sources.t4code.repo,
      baselineSha: baselines.sources.t4code.commitSha.slice(0, 8),
      newCommits: t4Commits,
      hasUpdates: t4HasUpdates,
      ...(t4Error ? { error: t4Error } : {}),
    },
    deferredCount: baselines.deferredItems.length,
  };
}

export function formatAuditMarkdown(report: AuditReport): string {
  const upstreamConclusion = report.upstream.error
    ? "无法判断"
    : report.upstream.hasNewStable
      ? "发现新 stable，可启动 `sync-upstream`"
      : "无新 stable";
  const lines: string[] = [
    "## 上游与双增强仓库增量巡检表",
    "",
    "| 仓库 | 当前基线 | 最新状态 | 变更结论 |",
    "| --- | --- | --- | --- |",
    `| \`${report.upstream.repo}\` | \`${report.upstream.baselineTag}\` | ${
      report.upstream.error
        ? `查询失败: ${report.upstream.error}`
        : `\`${report.upstream.latestStableTag ?? "unknown"}\``
    } | ${upstreamConclusion} |`,
    `| \`${report.enhancer.repo}\` | \`${report.enhancer.baselineTag ?? "-"}\` (\`${report.enhancer.baselineSha}\`) | ${
      report.enhancer.error
        ? `查询失败: ${report.enhancer.error}`
        : `\`${report.enhancer.latestReleaseTag ?? "-"}\` (+${report.enhancer.newCommits.length} commits)`
    } | ${report.enhancer.hasUpdates ? "有新发布/提交，需人工审阅" : "无新提交"} |`,
    `| \`${report.t4code.repo}\` | \`${report.t4code.baselineSha}\` | ${
      report.t4code.error
        ? `查询失败: ${report.t4code.error}`
        : `+${report.t4code.newCommits.length} commits`
    } | ${report.t4code.hasUpdates ? "有新提交，需人工审阅" : "无新提交"} |`,
    "",
  ];

  if (report.enhancer.newCommits.length > 0) {
    lines.push("### `t3code-enhancer` 新增提交", "");
    lines.push("| SHA | 日期 | 提交说明 |", "| --- | --- | --- |");
    for (const commit of report.enhancer.newCommits.slice(0, 20)) {
      lines.push(
        `| \`${commit.sha}\` | ${commit.date} | ${commit.subject.replaceAll("|", "\\|")} |`,
      );
    }
    lines.push("");
  }

  if (report.t4code.newCommits.length > 0) {
    lines.push("### `t4code` 新增提交", "");
    lines.push("| SHA | 日期 | 提交说明 |", "| --- | --- | --- |");
    for (const commit of report.t4code.newCommits.slice(0, 25)) {
      lines.push(
        `| \`${commit.sha}\` | ${commit.date} | ${commit.subject.replaceAll("|", "\\|")} |`,
      );
    }
    if (report.t4code.newCommits.length > 25) {
      lines.push(`| … | | 共 ${report.t4code.newCommits.length} 条，仅展示前 25 条 |`);
    }
    lines.push("");
  }

  lines.push(
    `> 说明：当前在 \`docs/plus/baselines.json\` 中登记了 ${report.deferredCount} 项延后项；所有新提交须经维护者明确确认后方可带入。`,
  );

  return lines.join("\n");
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const args = new Set(argv);
  const outMdIndex = argv.indexOf("--out-md");
  const outMdPath = outMdIndex >= 0 ? argv[outMdIndex + 1] : undefined;
  const report = await runDualSourceAudit();
  const markdown = formatAuditMarkdown(report);
  if (outMdPath) {
    NodeFS.writeFileSync(outMdPath, `${markdown}\n`, "utf8");
  }
  if (args.has("--json")) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  console.log(markdown);
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
