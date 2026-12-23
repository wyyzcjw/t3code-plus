import { DEFAULT_SERVER_SETTINGS, type ServerSettings } from "@t3tools/contracts";
import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";
import { describe, expect, it } from "vite-plus/test";

import { sourceIdFromUrl } from "./AddUsageLimitSourceDialog.logic";

describe("adding usage limit sources", () => {
  it.each([["http://proxy.test:8318/hub-a", "http://proxy.test:8318/hub-b"]])(
    "retains saved configurations for %s and %s",
    (firstUrl, secondUrl) => {
      let settings: ServerSettings = DEFAULT_SERVER_SETTINGS;
      const sources = [
        [firstUrl, "First hub", "first-key"],
        [secondUrl, "Second hub", "second-key"],
        [`${secondUrl}/extra`, "Third hub", "third-key"],
      ] as const;
      for (const [url, label, managementKey] of sources) {
        const id = sourceIdFromUrl(url, settings.usageLimitSources);
        settings = applyServerSettingsPatch(settings, {
          usageLimitSources: {
            [id]: { kind: "cliproxy", url, label, managementKey, enabled: true },
          },
        });
      }
      expect(Object.values(settings.usageLimitSources)).toEqual(
        sources.map(([url, label, managementKey]) => ({
          kind: "cliproxy",
          url,
          label,
          managementKey,
          enabled: true,
        })),
      );
    },
  );
});

it("keeps Magpie and ordinary HTTP sources distinct at the same URL", () => {
  const url = "https://gateway.test";
  const http = sourceIdFromUrl(url, {}, "http");
  const magpie = sourceIdFromUrl(url, {}, "magpie");
  const config = { url, kind: "http" as const, managementKey: "", enabled: true };
  const sources = { [http]: config, [magpie]: config };
  expect(magpie).not.toBe(http);
  expect(sourceIdFromUrl(url, sources, "http")).toBe(http);
  expect(sourceIdFromUrl(url, sources, "magpie")).toBe(magpie);
});
