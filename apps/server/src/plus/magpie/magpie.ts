import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import type {
  ServerProviderUsageWindow,
  UsageLimitSourceAccount,
  UsageLimitSourceSnapshot,
} from "@t3tools/contracts/providerUsageLimits";
import {
  clampPercent,
  makeUsageLimits,
  makeUnavailableUsageLimits,
} from "@t3tools/provider-core/server/usageLimits";
import { supportsBearerTokenTransport } from "@t3tools/shared/url";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { codexPlanLabel } from "../../provider/CodexProvider.ts";
type HttpQuotaAccount = NonNullable<UsageLimitSourceSnapshot["quotaAccounts"]>[number];
const MAGPIE_AUTO_URL = "auto";
const DEFAULT_MAGPIE_URL = "http://127.0.0.1:3425";
const MAX_QUOTA_RESPONSE_BYTES = 4 * 1024 * 1024;
const SESSION_MINS = 5 * 60;
const WEEK_MINS = 7 * 24 * 60;
const MONTH_MINS = 30 * 24 * 60;

const GatewayFile = Schema.Struct({
  url: Schema.optional(Schema.String),
  addr: Schema.optional(Schema.String),
});

const HelloResponse = Schema.Struct({
  name: Schema.optional(Schema.String),
  version: Schema.optional(Schema.String),
});

const MagpieWindowHolds = Schema.Struct({
  since: Schema.optional(Schema.String),
});

const MagpieQuotaWindow = Schema.Struct({
  name: Schema.String,
  used: Schema.optional(Schema.Number),
  remaining: Schema.optional(Schema.Number),
  resetsAt: Schema.optional(Schema.String),
  unlimited: Schema.optional(Schema.Boolean),
  text: Schema.optional(Schema.Boolean),
  aside: Schema.optional(Schema.Boolean),
  display: Schema.optional(Schema.String),
  balance: Schema.optional(Schema.Unknown),
  holds: Schema.optional(Schema.NullOr(MagpieWindowHolds)),
});

const MagpieBalancePart = Schema.Struct({
  label: Schema.String,
  text: Schema.String,
});

const MagpieQuotaEntry = Schema.Struct({
  provider: Schema.String,
  name: Schema.optional(Schema.String),
  kind: Schema.optional(Schema.String),
  plan: Schema.optional(Schema.String),
  user: Schema.optional(Schema.String),
  alias: Schema.optional(Schema.String),
  windows: Schema.optional(Schema.NullOr(Schema.Array(MagpieQuotaWindow))),
  balance: Schema.optional(Schema.String),
  balanceSplit: Schema.optional(Schema.NullOr(Schema.Array(MagpieBalancePart))),
  error: Schema.optional(Schema.String),
  asOf: Schema.optional(Schema.String),
  readAt: Schema.optional(Schema.String),
});

const MagpieQuotaResponse = Schema.Struct({
  data: Schema.Array(MagpieQuotaEntry),
});

const decodeGatewayFile = Schema.decodeUnknownOption(Schema.fromJsonString(GatewayFile));
const decodeHello = Schema.decodeUnknownOption(Schema.fromJsonString(HelloResponse));
const decodeQuotaResponse = Schema.decodeUnknownEffect(Schema.fromJsonString(MagpieQuotaResponse));
function normalizeIsoTimestamp(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const parsed = DateTime.make(value);
  return Option.isSome(parsed) ? DateTime.formatIso(parsed.value) : undefined;
}

function slugToken(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function normalizeMagpieEndpoint(
  raw: string,
): { readonly origin: string; readonly endpoint: string } | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === MAGPIE_AUTO_URL) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  const parsed = URL.parse(withScheme);
  if (
    !parsed ||
    !/^https?:$/.test(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    return null;
  }
  const pathname = parsed.pathname.replace(/(\/v1)?\/*$/i, "");
  return {
    origin: parsed.origin,
    endpoint: `${parsed.origin}${pathname}`,
  };
}

function readLimitedBody(response: HttpClientResponse.HttpClientResponse, maxBytes: number) {
  let bytes = 0;
  return response.stream.pipe(
    Stream.mapEffect((chunk) => {
      bytes += chunk.byteLength;
      return bytes > maxBytes
        ? Effect.fail(
            new HttpClientError.DecodeError({
              request: response.request,
              response,
              description: `Magpie response exceeds ${maxBytes} bytes.`,
            }),
          )
        : Effect.succeed(chunk);
    }),
    Stream.decodeText(),
    Stream.runFold(
      () => "",
      (acc, chunk) => acc + chunk,
    ),
  );
}

function mapMagpieProviderToDriver(provider: string): ProviderDriverKind | undefined {
  switch (provider.trim().toLowerCase()) {
    case "claude":
      return ProviderDriverKind.make("claudeAgent");
    case "codex":
      return ProviderDriverKind.make("codex");
    case "grok":
    case "xai":
    case "cursor":
      return ProviderDriverKind.make("cursor");
    case "opencode":
      return ProviderDriverKind.make("opencode");
    case "pi":
      return ProviderDriverKind.make("pi");
    case "muse":
      return ProviderDriverKind.make("muse");
    case "antigravity":
    case "agy-cli":
      return ProviderDriverKind.make("antigravity");
    default:
      return undefined;
  }
}

function inferWindowKindAndDuration(
  name: string,
  sinceIso: string | undefined,
  resetsAtIso: string | undefined,
): {
  readonly kind: ServerProviderUsageWindow["kind"];
  readonly windowDurationMins?: number;
} {
  const lower = name.trim().toLowerCase();
  if (/\b5\s*h(?:ours?|r)?\b/.test(lower) || lower === "session") {
    return { kind: "session", windowDurationMins: SESSION_MINS };
  }
  if (/\b7\s*d(?:ays?)?\b/.test(lower) || /\bweekly\b/.test(lower)) {
    return { kind: "weekly", windowDurationMins: WEEK_MINS };
  }
  if (/\b30\s*d(?:ays?)?\b/.test(lower) || /\bmonthly\b/.test(lower)) {
    return { kind: "monthly", windowDurationMins: MONTH_MINS };
  }
  const sinceMs = sinceIso ? Date.parse(sinceIso) : Number.NaN;
  const resetsMs = resetsAtIso ? Date.parse(resetsAtIso) : Number.NaN;
  if (Number.isFinite(sinceMs) && Number.isFinite(resetsMs) && resetsMs > sinceMs) {
    const mins = Math.round((resetsMs - sinceMs) / 60_000);
    if (mins >= 27 * 24 * 60) return { kind: "monthly", windowDurationMins: mins };
    if (mins >= 6 * 24 * 60) return { kind: "weekly", windowDurationMins: mins };
    if (mins >= 60) return { kind: "session", windowDurationMins: mins };
    if (mins > 0) return { kind: "other", windowDurationMins: mins };
  }
  return { kind: "other" };
}

function mapMagpieWindowIdentity(
  driver: ProviderDriverKind | undefined,
  rawName: string,
  sinceIso?: string,
  resetsAtIso?: string,
  rawProvider?: string,
): {
  readonly id: string;
  readonly kind: ServerProviderUsageWindow["kind"];
  readonly label: string;
  readonly windowDurationMins?: number;
} {
  const name = rawName.trim();
  const inferred = inferWindowKindAndDuration(name, sinceIso, resetsAtIso);
  const providerKey = rawProvider?.trim().toLowerCase();

  if (driver === "claudeAgent") {
    const scopedMatch = name.match(/^7\s*days?\s*[·•-]\s*(.+)$/i);
    if (scopedMatch?.[1]) {
      const modelName = scopedMatch[1].trim();
      return {
        id: `seven_day_${slugToken(modelName) || "scoped"}`,
        kind: "weekly",
        label: `Weekly · ${modelName}`,
        windowDurationMins: WEEK_MINS,
      };
    }
    if (inferred.kind === "session") {
      return {
        id: "five_hour",
        kind: "session",
        label: "Session",
        windowDurationMins: inferred.windowDurationMins ?? SESSION_MINS,
      };
    }
    if (inferred.kind === "weekly") {
      return {
        id: "seven_day",
        kind: "weekly",
        label: "Weekly",
        windowDurationMins: inferred.windowDurationMins ?? WEEK_MINS,
      };
    }
  }

  if (driver === "codex") {
    if (inferred.kind === "session") {
      return {
        id: "primary",
        kind: "session",
        label: "Session",
        windowDurationMins: inferred.windowDurationMins ?? SESSION_MINS,
      };
    }
    if (inferred.kind === "weekly") {
      return {
        id: "secondary",
        kind: "weekly",
        label: "Weekly",
        windowDurationMins: inferred.windowDurationMins ?? WEEK_MINS,
      };
    }
    if (inferred.kind === "monthly") {
      return {
        id: "primary",
        kind: "monthly",
        label: "Monthly",
        windowDurationMins: inferred.windowDurationMins ?? MONTH_MINS,
      };
    }
  }

  const isGrokBilling = providerKey === "grok" || providerKey === "xai" || driver === "grok";
  if (isGrokBilling && (inferred.kind === "weekly" || inferred.kind === "monthly")) {
    return {
      id: "subscription",
      kind: inferred.kind,
      label: inferred.kind === "weekly" ? "Weekly" : "Monthly",
      ...(inferred.windowDurationMins !== undefined
        ? { windowDurationMins: inferred.windowDurationMins }
        : {}),
    };
  }

  if (driver === "cursor") {
    const lower = name.toLowerCase();
    if (lower === "total" || lower === "overall") {
      return {
        id: "totalPercentUsed",
        kind: "monthly",
        label: "Overall",
        ...(inferred.windowDurationMins !== undefined
          ? { windowDurationMins: inferred.windowDurationMins }
          : {}),
      };
    }
    if (lower === "cursor models" || lower === "auto") {
      return {
        id: "autoPercentUsed",
        kind: "monthly",
        label: "Cursor Models",
        ...(inferred.windowDurationMins !== undefined
          ? { windowDurationMins: inferred.windowDurationMins }
          : {}),
      };
    }
    if (lower === "other models" || lower === "api") {
      return {
        id: "apiPercentUsed",
        kind: "monthly",
        label: "Other Models",
        ...(inferred.windowDurationMins !== undefined
          ? { windowDurationMins: inferred.windowDurationMins }
          : {}),
      };
    }
    if (inferred.kind === "weekly" || inferred.kind === "monthly") {
      return {
        id: "subscription",
        kind: inferred.kind,
        label: inferred.kind === "weekly" ? "Weekly" : "Monthly",
        ...(inferred.windowDurationMins !== undefined
          ? { windowDurationMins: inferred.windowDurationMins }
          : {}),
      };
    }
  }

  return {
    id: slugToken(name) || "window",
    kind: inferred.kind,
    label: name || "Usage",
    ...(inferred.windowDurationMins !== undefined
      ? { windowDurationMins: inferred.windowDurationMins }
      : {}),
  };
}

function mapMagpiePlan(driver: ProviderDriverKind, plan: string | undefined): string | undefined {
  const trimmed = plan?.trim();
  if (!trimmed) return undefined;
  if (driver === "codex") return codexPlanLabel(trimmed);
  if (driver === "claudeAgent") {
    const lower = trimmed.toLowerCase();
    if (lower === "max") return "Max";
    if (lower === "pro") return "Pro";
    if (lower === "ultra") return "Ultra";
  }
  return trimmed;
}

function mapMagpieWindows(
  driver: ProviderDriverKind | undefined,
  rawWindows: ReadonlyArray<typeof MagpieQuotaWindow.Type> | null | undefined,
  rawProvider?: string,
): ReadonlyArray<ServerProviderUsageWindow> {
  if (!rawWindows || rawWindows.length === 0) return [];
  const usedIds = new Set<string>();
  const windows: ServerProviderUsageWindow[] = [];

  for (const raw of rawWindows) {
    // Per magpie-api spec, text/balance/unlimited entries do not represent percentage readings.
    if (raw.text === true || raw.unlimited === true || raw.balance != null) continue;
    const rawUsed =
      typeof raw.used === "number" && Number.isFinite(raw.used)
        ? raw.used
        : typeof raw.remaining === "number" && Number.isFinite(raw.remaining)
          ? 100 - raw.remaining
          : undefined;
    if (rawUsed === undefined) continue;
    const resetsAt = normalizeIsoTimestamp(raw.resetsAt);
    const identity = mapMagpieWindowIdentity(
      driver,
      raw.name,
      raw.holds?.since,
      resetsAt,
      rawProvider,
    );
    let id = identity.id;
    for (let suffix = 2; usedIds.has(id); suffix += 1) {
      id = `${identity.id}_${suffix}`;
    }
    usedIds.add(id);
    windows.push({
      id,
      kind: identity.kind,
      label: identity.label,
      usedPercent: clampPercent(rawUsed),
      ...(resetsAt ? { resetsAt } : {}),
      ...(identity.windowDurationMins !== undefined
        ? { windowDurationMins: identity.windowDurationMins }
        : {}),
    });
  }
  return windows;
}

function isAntigravityIntentionalSkip(provider: string, error: string | undefined): boolean {
  const lowerProvider = provider.trim().toLowerCase();
  if (lowerProvider !== "antigravity" && lowerProvider !== "agy-cli") return false;
  const lowerError = error?.trim().toLowerCase() ?? "";
  return lowerError.includes("usage not read") || lowerError.includes("account at risk");
}

// Only treat `entry.user` as an email identity when it looks like an email address so
// display names or nicknames cannot falsely merge unrelated accounts across devices.
function normalizeMagpieEmail(user: string | undefined): string | undefined {
  const trimmed = user?.trim();
  if (!trimmed || !trimmed.includes("@") || /\s/.test(trimmed)) return undefined;
  return trimmed;
}

function entryIdentity(entry: typeof MagpieQuotaEntry.Type, usedIds: Set<string>): string {
  const base = slugToken(entry.provider) || "provider";
  const qualifier =
    entry.user?.trim() ||
    entry.alias?.trim() ||
    entry.name?.trim() ||
    entry.kind?.trim() ||
    "default";
  const raw = `${base}:${qualifier}`;
  if (!usedIds.has(raw)) {
    usedIds.add(raw);
    return raw;
  }
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${raw}:${suffix}`;
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }
  }
}

function mapMagpieQuotaEntries(
  entries: ReadonlyArray<typeof MagpieQuotaEntry.Type>,
  nowIso: string,
) {
  const accounts: UsageLimitSourceAccount[] = [];
  const quotaAccounts: HttpQuotaAccount[] = [];

  const usedIds = new Set<string>();

  for (const entry of entries) {
    const providerKey = entry.provider.trim().toLowerCase();
    if (!providerKey) continue;

    const checkedAt =
      normalizeIsoTimestamp(entry.readAt) ?? normalizeIsoTimestamp(entry.asOf) ?? nowIso;
    const id = entryIdentity(entry, usedIds);

    if (entry.balance?.trim()) {
      const split = (entry.balanceSplit ?? [])
        .filter((part) => part.label.trim().length > 0 && part.text.trim().length > 0)
        .map((part) => ({ label: part.label.trim(), text: part.text.trim() }));
      quotaAccounts.push({
        id: id + ":balance",
        label: [
          entry.alias?.trim() || entry.name?.trim() || entry.provider.trim(),
          entry.balance.trim(),
          ...split.map((item) => item.label + " " + item.text),
        ].join(" · "),
        windows: [],
      });
      if (entry.kind === "balance") continue;
    }

    const driver = mapMagpieProviderToDriver(providerKey);
    const windows = mapMagpieWindows(driver, entry.windows, providerKey);

    if (driver !== undefined) {
      if (windows.length === 0 && isAntigravityIntentionalSkip(providerKey, entry.error)) {
        continue;
      }
      const email = normalizeMagpieEmail(entry.user);
      const plan = mapMagpiePlan(driver, entry.plan);

      if (windows.length > 0) {
        accounts.push({
          id,
          driver,
          ...(email ? { email } : {}),
          ...(plan ? { plan } : {}),
          usageLimits: makeUsageLimits({ checkedAt, windows }),
        });
      } else if (entry.error?.trim()) {
        accounts.push({
          id,
          driver,
          ...(email ? { email } : {}),
          ...(plan ? { plan } : {}),
          usageLimits: makeUnavailableUsageLimits({
            checkedAt,
            reason: "probeFailed",
            message: "Magpie could not read this account.",
          }),
        });
      }
      continue;
    }

    if (windows.length > 0) {
      const displayName = entry.name?.trim() || entry.provider.trim();
      const qualifier = entry.user?.trim() || entry.alias?.trim();
      const label =
        qualifier && qualifier.toLowerCase() !== displayName.toLowerCase()
          ? `${displayName} · ${qualifier}`
          : displayName;
      quotaAccounts.push({
        id,
        label,
        windows: windows.map(
          ({ id: windowId, kind, label: windowLabel, usedPercent, resetsAt }) => ({
            id: windowId,
            kind,
            label: windowLabel,
            usedPercent,
            ...(resetsAt ? { resetsAt } : {}),
          }),
        ),
      });
    }
  }

  return { accounts, quotaAccounts };
}

export const makeMagpieReader = Effect.gen(function* () {
  const client = yield* HttpClient.HttpClient;
  const fsOption = yield* Effect.serviceOption(FileSystem.FileSystem);
  const pathOption = yield* Effect.serviceOption(Path.Path);

  const gatewayFileCandidates = (): ReadonlyArray<string> => {
    if (Option.isNone(pathOption)) return [];
    const path = pathOption.value;
    const candidates: string[] = [];
    const magpieDir = process.env.MAGPIE_CONFIG_DIR?.trim();
    if (magpieDir) candidates.push(path.join(magpieDir, "gateway.json"));
    const xdg = process.env.XDG_CONFIG_HOME?.trim();
    if (xdg) candidates.push(path.join(xdg, "magpie", "gateway.json"));
    const home = process.env.HOME?.trim() || process.env.USERPROFILE?.trim();
    if (home) candidates.push(path.join(home, ".config", "magpie", "gateway.json"));
    return [...new Set(candidates)];
  };

  const readGatewayFileUrl = Effect.fn("MagpieApi.readGatewayFileUrl")(function* () {
    if (Option.isNone(fsOption)) return null;
    const fs = fsOption.value;
    for (const filePath of gatewayFileCandidates()) {
      const content = yield* fs.readFileString(filePath).pipe(Effect.option);
      if (Option.isNone(content)) continue;
      const decoded = decodeGatewayFile(content.value);
      if (Option.isNone(decoded)) continue;
      const rawUrl = decoded.value.url?.trim() || decoded.value.addr?.trim();
      if (!rawUrl) continue;
      const normalized = normalizeMagpieEndpoint(rawUrl);
      if (
        normalized &&
        ["localhost", "127.0.0.1", "[::1]"].includes(new URL(normalized.endpoint).hostname)
      )
        return normalized;
    }
    return null;
  });

  const probeHello = Effect.fn("MagpieApi.probeHello")(function* (
    baseUrl: string,
    timeout: "1 second" | "2 seconds",
  ) {
    const response = yield* client
      .execute(
        HttpClientRequest.get(`${baseUrl}/api/hello`).pipe(
          HttpClientRequest.setHeader("Accept", "application/json"),
        ),
      )
      .pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap((res) => readLimitedBody(res, 64 * 1024)),
        Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
        Effect.timeout(timeout),
        Effect.option,
      );
    if (Option.isNone(response)) return null;
    const decoded = decodeHello(response.value);
    if (Option.isNone(decoded) || decoded.value.name?.toLowerCase() !== "magpie") return null;
    return {
      version: decoded.value.version?.trim() || undefined,
    };
  });

  return Effect.fn("Magpie.readQuotas")(function* (url: string, token: string, fresh: boolean) {
    let endpoint = normalizeMagpieEndpoint(url)?.endpoint;
    if (url === "auto" && !token) {
      const local = yield* readGatewayFileUrl();
      endpoint = undefined;
      for (const candidate of new Set([local?.endpoint, DEFAULT_MAGPIE_URL])) {
        if (candidate && (yield* probeHello(candidate, "1 second"))) {
          endpoint = candidate;
          break;
        }
      }
    }
    if (!endpoint)
      return { accounts: [], error: "Magpie gateway unavailable. Check its URL and token." };
    if (token && !supportsBearerTokenTransport(new URL(endpoint))) {
      return { accounts: [], error: "A remote Magpie gateway requires HTTPS when using a token." };
    }
    const request = HttpClientRequest.get(
      endpoint + "/v1/magpie/quotas" + (fresh ? "" : "?kept=1"),
    ).pipe(HttpClientRequest.setHeader("Accept", "application/json"));
    const response = yield* client
      .execute(
        token
          ? request.pipe(HttpClientRequest.setHeader("Authorization", "Bearer " + token))
          : request,
      )
      .pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap((res) => readLimitedBody(res, MAX_QUOTA_RESPONSE_BYTES)),
        Effect.flatMap(decodeQuotaResponse),
        Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
        Effect.timeout("10 seconds"),
        Effect.option,
      );
    if (Option.isNone(response))
      return {
        accounts: [],
        error: "Could not read Magpie quotas. Check the gateway URL and token.",
      };
    return mapMagpieQuotaEntries(response.value.data, DateTime.formatIso(yield* DateTime.now));
  });
});
