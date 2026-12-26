import { describe, expect, it } from "vite-plus/test";

import { magpieHttpsSuggestion, magpieUrlProblem, plusUsageSourceId } from "./magpieSource";

describe("Magpie usage sources", () => {
  it("keeps Magpie and ordinary HTTP sources distinct at the same URL", () => {
    const url = "https://gateway.test";
    const http = plusUsageSourceId(url, {}, "http");
    const magpie = plusUsageSourceId(url, {}, "magpie");
    const config = { url, kind: "http" as const, managementKey: "", enabled: true };
    const sources = { [http]: config, [magpie]: config };
    expect(magpie).not.toBe(http);
    expect(magpie.startsWith("plus-magpie-")).toBe(true);
    expect(plusUsageSourceId(url, sources, "http")).toBe(http);
    expect(plusUsageSourceId(url, sources, "magpie")).toBe(magpie);
  });

  it("accepts auto only without a token and refuses tokens over plain HTTP", () => {
    expect(magpieUrlProblem("auto", false)).toEqual({ skipUpstream: true, problem: null });
    expect(magpieUrlProblem("auto", true).problem).toBe("auto-with-token");
    expect(magpieUrlProblem("http://127.0.0.1:3425", true).problem).toBeNull();
    expect(magpieUrlProblem("http://gateway.test", true).problem).toBe("insecure-token");
    expect(magpieUrlProblem("https://gateway.test?x=1", false).problem).toBe("query-or-hash");
    expect(magpieHttpsSuggestion("http://gateway.test/v1", true)).toBe("https://gateway.test/v1");
  });
});
