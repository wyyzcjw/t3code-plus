import * as NodeServices from "@effect/platform-node/NodeServices";
import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { describe, expect } from "vite-plus/test";

import {
  EMPTY_MCP_CONFIG_JSON,
  hasAntigravityGlobalHooks,
  isEmptyMcpConfigPlaceholder,
  prepareAntigravityHelperProfile,
  resolveAntigravityGlobalMcpConfigPath,
  readAntigravityMcpReuse,
  linkAntigravityGlobalMcpConfig,
} from "./mcpProfile.ts";

describe("T23 Antigravity global MCP reuse & helper isolation", () => {
  it("recognizes 0-byte and empty mcpServers JSON placeholders while preserving non-empty configs", () => {
    expect(isEmptyMcpConfigPlaceholder("")).toBe(true);
    expect(isEmptyMcpConfigPlaceholder("   \n")).toBe(true);
    expect(isEmptyMcpConfigPlaceholder("{}")).toBe(true);
    expect(isEmptyMcpConfigPlaceholder('{"mcpServers":{}}')).toBe(true);
    expect(
      isEmptyMcpConfigPlaceholder('{"mcpServers":{"context7":{"url":"https://example.com"}}}'),
    ).toBe(false);
    expect(isEmptyMcpConfigPlaceholder("not-json")).toBe(false);
  });

  it.effect("keeps the configured default but never enables reuse on a settings read failure", () =>
    Effect.gen(function* () {
      expect(yield* readAntigravityMcpReuse(Effect.succeed({ plus: {} }))).toBe(true);
      expect(
        yield* readAntigravityMcpReuse(
          Effect.succeed({ plus: { "plus.agent.antigravityMcpReuse": false } }),
        ),
      ).toBe(false);
      expect(yield* readAntigravityMcpReuse(Effect.fail("settings unavailable"))).toBe(false);
    }),
  );

  it.effect(
    "falls back to ~/.gemini/antigravity/mcp_config.json and replaces empty placeholders",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-agy-mcp-" });
        const userHome = path.join(root, "home");
        const profileDir = path.join(root, "profile");
        const fallbackMcp = path.join(userHome, ".gemini", "antigravity", "mcp_config.json");
        const profileMcp = path.join(profileDir, "config", "mcp_config.json");

        yield* fs.makeDirectory(path.dirname(fallbackMcp), { recursive: true });
        yield* fs.writeFileString(
          fallbackMcp,
          '{"mcpServers":{"docs":{"command":"npx","args":["docs"]}}}',
        );
        yield* fs.makeDirectory(path.dirname(profileMcp), { recursive: true });
        yield* fs.writeFileString(profileMcp, EMPTY_MCP_CONFIG_JSON);

        const resolved = yield* resolveAntigravityGlobalMcpConfigPath(userHome);
        expect(resolved).toBe(fallbackMcp);

        yield* linkAntigravityGlobalMcpConfig({
          profileDirectory: profileDir,
          userHome,
        });
        expect(yield* fs.realPath(profileMcp)).toBe(yield* fs.realPath(fallbackMcp));
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("preserves non-empty profile-local mcp_config.json overrides", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-agy-local-" });
      const userHome = path.join(root, "home");
      const profileDir = path.join(root, "profile");
      const globalMcp = path.join(userHome, ".gemini", "config", "mcp_config.json");
      const profileMcp = path.join(profileDir, "config", "mcp_config.json");
      const localBody = '{"mcpServers":{"local-only":{"command":"echo"}}}';

      yield* fs.makeDirectory(path.dirname(globalMcp), { recursive: true });
      yield* fs.writeFileString(globalMcp, '{"mcpServers":{"global":{"command":"echo"}}}');
      yield* fs.makeDirectory(path.dirname(profileMcp), { recursive: true });
      yield* fs.writeFileString(profileMcp, localBody);

      yield* linkAntigravityGlobalMcpConfig({
        profileDirectory: profileDir,
        userHome,
      });
      expect(yield* fs.readFileString(profileMcp)).toBe(localBody);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "isolates helper profile with empty mcp_config.json and linked credentials while guarding hooks",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-agy-helper-" });
        const profileDir = path.join(root, "profile-abc");
        const tokenFile = path.join(profileDir, "antigravity-acp", "acp_token.json");
        yield* fs.makeDirectory(path.dirname(tokenFile), { recursive: true });
        yield* fs.writeFileString(tokenFile, '{"token":"ok"}');

        expect(yield* hasAntigravityGlobalHooks(profileDir)).toBe(false);
        const helperDir = yield* prepareAntigravityHelperProfile({
          sourceProfileDirectory: profileDir,
          platform: "darwin",
        });
        expect(yield* fs.readFileString(path.join(helperDir, "config", "mcp_config.json"))).toBe(
          EMPTY_MCP_CONFIG_JSON,
        );
        expect(
          yield* fs.readFileString(path.join(helperDir, "antigravity-acp", "acp_token.json")),
        ).toBe('{"token":"ok"}');

        const hooksPath = path.join(profileDir, "config", "hooks.json");
        yield* fs.makeDirectory(path.dirname(hooksPath), { recursive: true });
        yield* fs.writeFileString(hooksPath, '{"hooks":{"preTool":{"command":"echo"}}}');
        expect(yield* hasAntigravityGlobalHooks(profileDir)).toBe(true);
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("handles concurrent helper profile preparation without symlink races", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-agy-concurrent-" });
      const profileDir = path.join(root, "profile-race");

      const results = yield* Effect.all(
        Array.from({ length: 4 }, () =>
          prepareAntigravityHelperProfile({
            sourceProfileDirectory: profileDir,
            platform: "darwin",
          }),
        ),
        { concurrency: "unbounded" },
      );

      expect(new Set(results).size).toBe(1);
      expect(yield* fs.readFileString(path.join(results[0]!, "config", "mcp_config.json"))).toBe(
        EMPTY_MCP_CONFIG_JSON,
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
