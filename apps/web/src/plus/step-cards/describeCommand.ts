// T3 Code Plus S5, adapted from stardust (zds-xiaoxin/stardust): commands
// folded into plain-language steps, rebuilt on Plus tokens. Rule-based
// descriptions only (no model call); unknown commands show the raw line.
import { mSource, msg } from "gt-react";

import type { MessageResolver } from "../../i18n/messages";

const MAX_FALLBACK_LENGTH = 160;
const MAX_DETAIL_LENGTH = 64;

function truncate(text: string, max: number): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
}

/** Split on shell separators that sit outside quotes. */
function splitSegments(command: string): string[] {
  const segments: string[] = [];
  let current = "";
  let quote: string | null = null;
  for (let i = 0; i < command.length; i++) {
    const char = command[i]!;
    if (quote !== null) {
      current += char;
      if (char === quote && command[i - 1] !== "\\") quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    const pair = command.slice(i, i + 2);
    if (pair === "&&" || pair === "||") {
      segments.push(current);
      current = "";
      i++;
      continue;
    }
    if (char === ";" || char === "|" || char === "\n") {
      segments.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  segments.push(current);
  return segments.map((segment) => segment.trim()).filter((segment) => segment.length > 0);
}

/** Tokenize one segment, honoring single/double quotes and escapes. */
function tokenize(segment: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: string | null = null;
  let started = false;
  for (let i = 0; i < segment.length; i++) {
    const char = segment[i]!;
    if (quote !== null) {
      if (char === quote) {
        quote = null;
      } else if (char === "\\" && quote === '"' && i + 1 < segment.length) {
        current += segment[++i];
      } else {
        current += char;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      started = true;
      continue;
    }
    if (char === "\\" && i + 1 < segment.length) {
      current += segment[++i];
      started = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (started || current.length > 0) tokens.push(current);
      current = "";
      started = false;
      continue;
    }
    current += char;
    started = true;
  }
  if (started || current.length > 0) tokens.push(current);
  return tokens;
}

function baseName(token: string): string {
  const clean = token.replace(/\\/g, "/").replace(/\/+$/, "");
  const name = clean.slice(clean.lastIndexOf("/") + 1);
  return name.replace(/\.(exe|cmd|bat|ps1)$/i, "").toLowerCase();
}

const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ash", "ksh", "fish"]);
const SKIPPABLE_PROGRAMS = new Set(["cd", "export", "set", "source", ".", "pushd", "popd"]);
const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;

/**
 * Reduce a command line to the tokens of its first meaningful segment:
 * unwraps `bash -lc '…'`, drops leading env assignments / sudo / env, and
 * skips setup segments (`cd … && …`) in favor of the work that follows.
 */
function meaningfulTokens(command: string, depth = 0): string[] {
  if (depth > 4) return [];
  const segments = splitSegments(command);
  for (const segment of segments) {
    let tokens = tokenize(segment);
    while (tokens.length > 0 && ENV_ASSIGNMENT.test(tokens[0]!)) tokens = tokens.slice(1);
    if (tokens.length === 0) continue;
    const program = baseName(tokens[0]!);
    if (program === "sudo" || program === "env" || program === "command" || program === "exec") {
      const rest = tokens.slice(1).filter((token) => !token.startsWith("-"));
      if (rest.length > 0) return meaningfulTokens(rest.join(" "), depth + 1);
      continue;
    }
    if (SHELLS.has(program)) {
      const flagIndex = tokens.findIndex((token) => /^-[a-z]*c[a-z]*$/.test(token));
      const inner = flagIndex >= 0 ? tokens[flagIndex + 1] : undefined;
      if (inner) return meaningfulTokens(inner, depth + 1);
      continue;
    }
    if (SKIPPABLE_PROGRAMS.has(program) && segments.length > 1) continue;
    return tokens;
  }
  return [];
}

function firstPositional(tokens: readonly string[], from: number): string | undefined {
  for (let i = from; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token === "--") return tokens[i + 1];
    if (!token.startsWith("-")) return token;
  }
  return undefined;
}

function flagValue(tokens: readonly string[], flags: readonly string[]): string | undefined {
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (flags.includes(token)) return tokens[i + 1];
    for (const flag of flags) {
      if (flag.startsWith("--") && token.startsWith(`${flag}=`)) {
        return token.slice(flag.length + 1);
      }
    }
  }
  return undefined;
}

function describeGit(tokens: readonly string[], resolve: MessageResolver): string | null {
  // Skip global options such as -C <path> / -c key=value before the subcommand.
  let index = 1;
  while (index < tokens.length) {
    const token = tokens[index]!;
    if (token === "-C" || token === "-c") index += 2;
    else if (token.startsWith("-")) index += 1;
    else break;
  }
  const sub = tokens[index]?.toLowerCase();
  const arg = firstPositional(tokens, index + 1);
  switch (sub) {
    case "status":
      return resolve(msg("Check git status"));
    case "diff":
      return tokens.some((token) => token === "--stat")
        ? resolve(msg("Summarize git changes"))
        : resolve(msg("View git diff"));
    case "log":
      return resolve(msg("View git history"));
    case "show":
      return resolve(msg("Show git object"));
    case "blame":
      return arg
        ? resolve(msg`Blame ${{ file: truncate(arg, MAX_DETAIL_LENGTH) }}`)
        : resolve(msg("Blame file"));
    case "add":
      return resolve(msg("Stage changes"));
    case "commit": {
      const message = flagValue(tokens, ["-m", "--message"]);
      return message
        ? resolve(msg`Commit: ${{ message: truncate(message, MAX_DETAIL_LENGTH) }}`)
        : resolve(msg("Commit changes"));
    }
    case "push":
      return resolve(msg("Push commits"));
    case "pull":
      return resolve(msg("Pull latest changes"));
    case "fetch":
      return resolve(msg("Fetch from remote"));
    case "checkout":
    case "switch": {
      const creates = tokens.some((token) => token === "-b" || token === "-c");
      if (creates && arg) {
        return resolve(msg`Create branch ${{ branch: truncate(arg, MAX_DETAIL_LENGTH) }}`);
      }
      return arg && arg !== "-"
        ? resolve(msg`Switch to branch ${{ branch: truncate(arg, MAX_DETAIL_LENGTH) }}`)
        : resolve(msg("Switch branch"));
    }
    case "branch":
      return arg
        ? resolve(msg`Create branch ${{ branch: truncate(arg, MAX_DETAIL_LENGTH) }}`)
        : resolve(msg("List branches"));
    case "merge":
      return arg
        ? resolve(msg`Merge ${{ branch: truncate(arg, MAX_DETAIL_LENGTH) }}`)
        : resolve(msg("Merge branch"));
    case "rebase":
      return resolve(msg("Rebase branch"));
    case "stash":
      return resolve(msg("Stash changes"));
    case "reset":
      return resolve(msg("Reset changes"));
    case "restore":
      return resolve(msg("Restore files"));
    case "clone":
      return resolve(msg("Clone repository"));
    case "init":
      return resolve(msg("Initialize git repository"));
    case "worktree":
      return resolve(msg("Manage git worktrees"));
    case "remote":
      return resolve(msg("Manage git remotes"));
    case "tag":
      return resolve(msg("Manage git tags"));
    case "cherry-pick":
      return resolve(msg("Cherry-pick commit"));
    case "revert":
      return resolve(msg("Revert commit"));
    case "mv":
      return resolve(msg("Move tracked file"));
    case "rm":
      return resolve(msg("Remove tracked file"));
    case "config":
      return resolve(msg("Configure git"));
    case "rev-parse":
    case "describe":
      return resolve(msg("Inspect git revision"));
    default:
      return sub ? resolve(msg`Run git ${{ subcommand: truncate(sub, MAX_DETAIL_LENGTH) }}`) : null;
  }
}

const PACKAGE_MANAGERS = new Set(["pnpm", "npm", "yarn", "bun"]);

function describePackageManager(
  program: string,
  tokens: readonly string[],
  resolve: MessageResolver,
): string | null {
  // Skip global options such as --filter <pkg> / -C <path> before the subcommand.
  let index = 1;
  while (index < tokens.length) {
    const token = tokens[index]!;
    if (token === "--filter" || token === "-C" || token === "--dir" || token === "--prefix") {
      index += 2;
    } else if (token.startsWith("-")) {
      index += 1;
    } else {
      break;
    }
  }
  const sub = tokens[index]?.toLowerCase();
  const arg = firstPositional(tokens, index + 1);
  switch (sub) {
    case undefined:
    case "install":
    case "i":
    case "ci":
      return resolve(msg("Install dependencies"));
    case "add":
      return arg
        ? resolve(msg`Install ${{ package: truncate(arg, MAX_DETAIL_LENGTH) }}`)
        : resolve(msg("Install dependencies"));
    case "remove":
    case "rm":
    case "uninstall":
      return arg
        ? resolve(msg`Remove ${{ package: truncate(arg, MAX_DETAIL_LENGTH) }}`)
        : resolve(msg("Remove dependencies"));
    case "update":
    case "upgrade":
      return resolve(msg("Update dependencies"));
    case "run":
      return arg
        ? resolve(
            msg`Run ${{ script: truncate(arg, MAX_DETAIL_LENGTH) }} script with ${{ manager: program }}`,
          )
        : resolve(msg("Run package script"));
    case "test":
      return resolve(msg("Run tests"));
    case "build":
      return resolve(msg("Build project"));
    case "dev":
    case "start":
      return resolve(msg("Start dev server"));
    case "lint":
      return resolve(msg("Run linter"));
    case "exec":
    case "dlx":
    case "x":
      return arg
        ? resolve(msg`Run ${{ tool: truncate(arg, MAX_DETAIL_LENGTH) }}`)
        : resolve(msg("Run package tool"));
    case "publish":
      return resolve(msg("Publish package"));
    case "link":
      return resolve(msg("Link package"));
    default:
      // `pnpm <script>` runs the script directly.
      return sub && !sub.startsWith("-")
        ? resolve(
            msg`Run ${{ script: truncate(sub, MAX_DETAIL_LENGTH) }} script with ${{ manager: program }}`,
          )
        : null;
  }
}

function describeKnown(
  program: string,
  tokens: readonly string[],
  resolve: MessageResolver,
): string | null {
  const arg = firstPositional(tokens, 1);
  const detail = arg ? truncate(arg, MAX_DETAIL_LENGTH) : undefined;
  switch (program) {
    case "git":
      return describeGit(tokens, resolve);
    case "vp":
    case "vite-plus": {
      const sub = tokens[1]?.toLowerCase();
      if (sub === "test") return resolve(msg("Run tests"));
      if (sub === "fmt" || sub === "format") return resolve(msg("Format code"));
      if (sub === "lint" || sub === "check") return resolve(msg("Run checks"));
      if (sub === "build") return resolve(msg("Build project"));
      if (sub === "i" || sub === "install") return resolve(msg("Install dependencies"));
      if (sub === "run") {
        const script = firstPositional(tokens, 2);
        return script
          ? resolve(msg`Run ${{ script: truncate(script, MAX_DETAIL_LENGTH) }} script`)
          : resolve(msg("Run script"));
      }
      return resolve(msg("Run Vite+ task"));
    }
    case "npx":
    case "bunx":
      return detail ? resolve(msg`Run ${{ tool: detail }}`) : resolve(msg("Run package tool"));
    case "node":
    case "tsx":
    case "ts-node":
    case "deno":
      return detail && !detail.startsWith("-")
        ? resolve(msg`Run script ${{ file: detail }}`)
        : resolve(msg("Run Node script"));
    case "python":
    case "python3":
      return detail && !detail.startsWith("-")
        ? resolve(msg`Run script ${{ file: detail }}`)
        : resolve(msg("Run Python script"));
    case "go": {
      const sub = tokens[1]?.toLowerCase();
      if (sub === "test") return resolve(msg("Run Go tests"));
      if (sub === "build") return resolve(msg("Build Go project"));
      if (sub === "run") return resolve(msg("Run Go program"));
      if (sub === "mod") return resolve(msg("Manage Go modules"));
      return resolve(msg("Run Go command"));
    }
    case "cargo": {
      const sub = tokens[1]?.toLowerCase();
      if (sub === "test") return resolve(msg("Run Rust tests"));
      if (sub === "build") return resolve(msg("Build Rust project"));
      if (sub === "check" || sub === "clippy") return resolve(msg("Check Rust project"));
      if (sub === "fmt") return resolve(msg("Format Rust code"));
      if (sub === "run") return resolve(msg("Run Rust program"));
      return resolve(msg("Run Cargo command"));
    }
    case "make":
      return detail
        ? resolve(msg`Run make target ${{ target: detail }}`)
        : resolve(msg("Run make"));
    case "docker": {
      const sub = tokens[1]?.toLowerCase();
      if (sub === "build") return resolve(msg("Build Docker image"));
      if (sub === "run") return resolve(msg("Run Docker container"));
      if (sub === "ps") return resolve(msg("List Docker containers"));
      if (sub === "logs") return resolve(msg("View Docker logs"));
      if (sub === "compose") {
        const action = tokens[2]?.toLowerCase();
        if (action === "up") return resolve(msg("Start Docker services"));
        if (action === "down") return resolve(msg("Stop Docker services"));
        if (action === "logs") return resolve(msg("View Docker logs"));
        if (action === "build") return resolve(msg("Build Docker image"));
      }
      return resolve(msg("Run Docker command"));
    }
    case "kubectl": {
      const sub = tokens[1]?.toLowerCase();
      if (sub === "get") return resolve(msg("Inspect Kubernetes resources"));
      if (sub === "apply") return resolve(msg("Apply Kubernetes config"));
      if (sub === "logs") return resolve(msg("View Kubernetes logs"));
      if (sub === "delete") return resolve(msg("Delete Kubernetes resources"));
      return resolve(msg("Run kubectl command"));
    }
    case "gh": {
      const area = tokens[1]?.toLowerCase();
      const action = tokens[2]?.toLowerCase();
      if (area === "pr" && action === "create") return resolve(msg("Create pull request"));
      if (area === "pr" && action === "view") return resolve(msg("View pull request"));
      if (area === "pr" && action === "list") return resolve(msg("List pull requests"));
      if (area === "pr" && action === "merge") return resolve(msg("Merge pull request"));
      if (area === "issue" && action === "create") return resolve(msg("Create issue"));
      if (area === "issue" && action === "list") return resolve(msg("List issues"));
      if (area === "run") return resolve(msg("Inspect GitHub Actions runs"));
      if (area === "repo" && action === "clone") return resolve(msg("Clone repository"));
      return resolve(msg("Run GitHub CLI command"));
    }
    case "ls":
    case "dir":
      return detail ? resolve(msg`List files in ${{ path: detail }}`) : resolve(msg("List files"));
    case "cat":
    case "head":
    case "tail":
    case "less":
    case "more":
      return detail ? resolve(msg`View ${{ file: detail }}`) : resolve(msg("View file"));
    case "grep":
    case "rg":
    case "ag":
    case "ack":
      return detail
        ? resolve(msg`Search code for ${{ pattern: detail }}`)
        : resolve(msg("Search code"));
    case "find":
    case "fd":
      return resolve(msg("Find files"));
    case "mkdir":
      return detail
        ? resolve(msg`Create directory ${{ path: detail }}`)
        : resolve(msg("Create directory"));
    case "rm":
    case "rmdir":
      return detail ? resolve(msg`Delete ${{ path: detail }}`) : resolve(msg("Delete files"));
    case "cp":
      return resolve(msg("Copy files"));
    case "mv":
      return resolve(msg("Move files"));
    case "touch":
      return detail
        ? resolve(msg`Create empty file ${{ file: detail }}`)
        : resolve(msg("Create empty file"));
    case "chmod":
      return resolve(msg("Change file permissions"));
    case "chown":
      return resolve(msg("Change file owner"));
    case "ln":
      return resolve(msg("Create link"));
    case "tar":
    case "zip":
      return resolve(msg("Create archive"));
    case "unzip":
      return resolve(msg("Extract archive"));
    case "curl":
    case "wget":
      return resolve(msg("Fetch URL"));
    case "echo":
    case "printf":
      return resolve(msg("Print text"));
    case "pwd":
      return resolve(msg("Show working directory"));
    case "which":
    case "whereis":
      return detail ? resolve(msg`Locate ${{ program: detail }}`) : resolve(msg("Locate program"));
    case "ps":
      return resolve(msg("List processes"));
    case "kill":
    case "pkill":
    case "killall":
      return resolve(msg("Stop process"));
    case "sed":
    case "awk":
      return resolve(msg("Process text"));
    case "jq":
      return resolve(msg("Process JSON"));
    case "diff":
      return resolve(msg("Compare files"));
    case "wc":
      return resolve(msg("Count lines"));
    case "du":
    case "df":
      return resolve(msg("Check disk usage"));
    case "rsync":
    case "scp":
      return resolve(msg("Sync files"));
    case "ssh":
      return detail
        ? resolve(msg`Connect to ${{ host: detail }}`)
        : resolve(msg("Connect over SSH"));
    case "ping":
      return resolve(msg("Ping host"));
    case "env":
    case "printenv":
      return resolve(msg("Show environment variables"));
    case "open":
    case "xdg-open":
      return detail ? resolve(msg`Open ${{ path: detail }}`) : resolve(msg("Open file"));
    case "code":
      return resolve(msg("Open in editor"));
    case "test":
    case "[":
      return resolve(msg("Check condition"));
    case "sleep":
      return resolve(msg("Wait"));
    case "date":
      return resolve(msg("Show current time"));
    case "whoami":
      return resolve(msg("Show current user"));
    case "hostname":
      return resolve(msg("Show host name"));
    default:
      return null;
  }
}

/**
 * Plain-language description of a terminal command. Components pass
 * `useMessages()` so the description follows a language switch; unknown
 * commands fall back to their raw first line.
 */
export function describeCommand(command: string, resolve: MessageResolver = mSource): string {
  const firstLine = command.trim().split("\n")[0]?.trim() ?? "";
  if (!firstLine) return resolve(msg("Run command"));
  const tokens = meaningfulTokens(command);
  if (tokens.length === 0) return truncate(firstLine, MAX_FALLBACK_LENGTH);
  const program = baseName(tokens[0]!);
  const described = PACKAGE_MANAGERS.has(program)
    ? describePackageManager(program, tokens, resolve)
    : describeKnown(program, tokens, resolve);
  return described ?? truncate(firstLine, MAX_FALLBACK_LENGTH);
}

/** True when the rule table produced the description (not the raw fallback). */
export function hasCommandDescription(command: string): boolean {
  const tokens = meaningfulTokens(command);
  if (tokens.length === 0) return false;
  const program = baseName(tokens[0]!);
  return PACKAGE_MANAGERS.has(program) || describeKnown(program, tokens, mSource) !== null;
}
