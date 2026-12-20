import { describe, expect, it } from "vite-plus/test";

import { describeCommand, hasCommandDescription } from "./describeCommand";

describe("describeCommand", () => {
  it("describes common git commands", () => {
    expect(describeCommand("git status --short")).toBe("Check git status");
    expect(describeCommand("git diff --stat HEAD")).toBe("Summarize git changes");
    expect(describeCommand("git -C /repo log --oneline -5")).toBe("View git history");
    expect(describeCommand('git commit -m "feat: step cards"')).toBe("Commit: feat: step cards");
    expect(describeCommand("git push origin feat/stardust-step-cards")).toBe("Push commits");
    expect(describeCommand("git switch -c feat/x")).toBe("Create branch feat/x");
    expect(describeCommand("git checkout main")).toBe("Switch to branch main");
  });

  it("describes package manager commands", () => {
    expect(describeCommand("pnpm install")).toBe("Install dependencies");
    expect(describeCommand("pnpm --filter @t3tools/web build")).toBe("Build project");
    expect(describeCommand("npm run test")).toBe("Run test script with npm");
    expect(describeCommand("pnpm exec tsc --noEmit")).toBe("Run tsc");
    expect(describeCommand("yarn add react")).toBe("Install react");
    expect(describeCommand("vp test run src/plus")).toBe("Run tests");
    expect(describeCommand("vp fmt")).toBe("Format code");
  });

  it("describes file operations", () => {
    expect(describeCommand("ls -la apps/web/src")).toBe("List files in apps/web/src");
    expect(describeCommand("cat package.json")).toBe("View package.json");
    expect(describeCommand("rg -n StepCard apps/web/src")).toBe("Search code for StepCard");
    expect(describeCommand("mkdir -p /tmp/x")).toBe("Create directory /tmp/x");
    expect(describeCommand("rm -rf /tmp/x")).toBe("Delete /tmp/x");
    expect(describeCommand("cp a.txt b.txt")).toBe("Copy files");
  });

  it("unwraps shells, env assignments, sudo and setup segments", () => {
    expect(describeCommand("bash -lc 'git status'")).toBe("Check git status");
    expect(describeCommand("FOO=1 pnpm test")).toBe("Run tests");
    expect(describeCommand("sudo systemctl restart nginx")).toBe("sudo systemctl restart nginx");
    expect(describeCommand("cd apps/web && pnpm build")).toBe("Build project");
    expect(describeCommand("git diff | head -n 50")).toBe("View git diff");
  });

  it("falls back to the raw first line for unknown commands", () => {
    expect(describeCommand("frobnicate --all\nsecond line")).toBe("frobnicate --all");
    expect(hasCommandDescription("frobnicate --all")).toBe(false);
    expect(hasCommandDescription("git status")).toBe(true);
    expect(describeCommand("")).toBe("Run command");
  });

  it("truncates long fallback lines and details", () => {
    const long = `unknown-tool ${"x".repeat(300)}`;
    expect(describeCommand(long).length).toBeLessThanOrEqual(160);
    expect(describeCommand(`cat ${"a/".repeat(80)}file.ts`).length).toBeLessThan(80);
  });
});
