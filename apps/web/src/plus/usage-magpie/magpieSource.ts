import { type UsageSourceKind, usageSourceId } from "@t3tools/client-runtime/usage-sources";
import type { UnifiedSettings } from "@t3tools/contracts/settings";
import { UsageLimitSourceId } from "@t3tools/contracts/usageLimitSourceId";
import { parseUrl, supportsBearerTokenTransport } from "@t3tools/shared/url";

/**
 * Plus `plus.usage.magpie`: Magpie sources are saved as ordinary `http` usage sources under an ID
 * with this prefix, so the server reads them like any HTTP quota source.
 */
export const MAGPIE_SOURCE_PREFIX = "plus-magpie-";
/** The address that asks the server to find a local Magpie gateway. */
export const MAGPIE_AUTO_URL = "auto";

/** A usage source kind as the Plus settings UI sees it. */
export type PlusUsageSourceKind = UsageSourceKind | "magpie";

type UsageSources = UnifiedSettings["usageLimitSources"];

export const isMagpieSourceId = (id: string): boolean => id.startsWith(MAGPIE_SOURCE_PREFIX);

/** The kind the settings UI shows for a saved source. */
export const plusUsageSourceKind = (
  id: string,
  source: { readonly kind: UsageSourceKind },
): PlusUsageSourceKind => (isMagpieSourceId(id) ? "magpie" : source.kind);

/** The server has no Magpie kind, so a Magpie source is saved as `http`. */
export const savedUsageSourceKind = (kind: PlusUsageSourceKind): UsageSourceKind =>
  kind === "magpie" ? "http" : kind;

/**
 * Only the sources of the same family: Magpie and ordinary HTTP sources stay distinct even when
 * they read the same URL.
 */
export function sourcesOfFamily(sources: UsageSources, kind: PlusUsageSourceKind): UsageSources {
  const magpie = kind === "magpie";
  return Object.fromEntries(
    Object.entries(sources).filter(([id]) => isMagpieSourceId(id) === magpie),
  ) as UsageSources;
}

/** The ID to save a source under, keeping Magpie IDs under their prefix. */
export function plusUsageSourceId(
  url: string,
  sources: UsageSources,
  kind: PlusUsageSourceKind,
): UsageLimitSourceId {
  if (kind !== "magpie") return usageSourceId(url, sourcesOfFamily(sources, kind), kind);
  const saved = Object.entries(sources).find(
    ([id, source]) => isMagpieSourceId(id) && source.url === url,
  );
  if (saved) return UsageLimitSourceId.make(saved[0]);
  const slug = (parseUrl(url)?.host ?? url)
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const base = `${MAGPIE_SOURCE_PREFIX}${slug || "source"}`;
  let id = base;
  for (let suffix = 2; id in sources; suffix += 1) {
    id = `${base}-${suffix}`;
  }
  return UsageLimitSourceId.make(id);
}

export type MagpieUrlProblem = "auto-with-token" | "query-or-hash" | "insecure-token";

/**
 * Magpie-only checks on top of the upstream URL checks. `null` with `auto` means the URL is fine
 * and the upstream URL check must be skipped.
 */
export function magpieUrlProblem(
  url: string,
  hasToken: boolean,
): { readonly skipUpstream: boolean; readonly problem: MagpieUrlProblem | null } {
  if (url === MAGPIE_AUTO_URL) {
    return { skipUpstream: true, problem: hasToken ? "auto-with-token" : null };
  }
  const endpoint = parseUrl(url);
  if (endpoint === null) return { skipUpstream: false, problem: null };
  if (endpoint.search || endpoint.hash) return { skipUpstream: false, problem: "query-or-hash" };
  if (hasToken && !supportsBearerTokenTransport(endpoint)) {
    return { skipUpstream: false, problem: "insecure-token" };
  }
  return { skipUpstream: false, problem: null };
}

/** The HTTPS address to offer when a token would go to a plain-HTTP Magpie gateway. */
export function magpieHttpsSuggestion(url: string, hasToken: boolean): string | undefined {
  if (magpieUrlProblem(url, hasToken).problem !== "insecure-token") return undefined;
  const endpoint = parseUrl(url);
  return endpoint && endpoint.protocol === "http:" && !endpoint.username && !endpoint.password
    ? `https://${endpoint.host}${endpoint.pathname}`
    : undefined;
}
