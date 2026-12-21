import type { UsageProviderKind } from "@t3tools/contracts";
import { collectLimitPools, type LimitAccount, type LimitPool } from "../usageLimits.ts";

export type UsageModelVendorFamily =
  | "openai"
  | "claude"
  | "gemini"
  | "grok"
  | "cursor"
  | "deepseek"
  | "qwen"
  | "kimi"
  | "zhipu"
  | "minimax"
  | "doubao";

export interface UsageModelPresentation {
  readonly displayName: string;
  readonly routePrefix: string | null;
  readonly vendorFamily: UsageModelVendorFamily | null;
}

const KNOWN_MODEL_FAMILY_PREFIX =
  /^(claude|gemini|gpt|grok|composer|deepseek|qwen|kimi|moonshot|glm|chatglm|minimax|doubao|o[134])(?=[-.\d]|$)/i;

const KNOWN_ROUTING_PREFIX = /^(auto|default|fast|smart|route|router|proxy)-(.+)$/i;

const DOT_VENDOR_PREFIX =
  /^(openai|anthropic|google|xai|deepseek|qwen|moonshot|zhipu|minimax)\.(.+)$/i;

const MODEL_VENDOR_MATCHERS: ReadonlyArray<readonly [RegExp, UsageModelVendorFamily]> = [
  [/^(?:gpt(?:[-.\d]|$)|o[134](?:-|$)|chatgpt|codex)|\bgpt-/i, "openai"],
  [/^claude(?:[-.\d]|$)|\bclaude-/i, "claude"],
  [/^gemini(?:[-.\d]|$)|\bgemini-/i, "gemini"],
  [/^grok(?:[-.\d]|$)|\bgrok-/i, "grok"],
  [/^composer(?:[-.\d]|$)/i, "cursor"],
  [/^deepseek(?:[-.\d]|$)|\bdeepseek-/i, "deepseek"],
  [/^qwen/i, "qwen"],
  [/^kimi(?:[-.\d]|$)|\bmoonshot\b/i, "kimi"],
  [/^(?:chat)?glm(?:[-.\d]|$)|\bzhipu\b/i, "zhipu"],
  [/^minimax(?:[-.\d]|$)/i, "minimax"],
  [/^doubao(?:[-.\d]|$)/i, "doubao"],
];

function splitRouteAndCore(rawModel: string): {
  readonly routePrefix: string | null;
  readonly core: string;
} {
  const parts: string[] = [];
  let core = rawModel.trim();

  const lastSlash = core.lastIndexOf("/");
  if (lastSlash > 0 && lastSlash < core.length - 1) {
    const slashPrefix = core.slice(0, lastSlash).trim();
    const afterSlash = core.slice(lastSlash + 1).trim();
    if (slashPrefix.length > 0 && afterSlash.length > 0) {
      parts.push(slashPrefix);
      core = afterSlash;
    }
  }

  const dotMatch = DOT_VENDOR_PREFIX.exec(core);
  if (dotMatch?.[1] && dotMatch[2] && KNOWN_MODEL_FAMILY_PREFIX.test(dotMatch[2])) {
    parts.push(dotMatch[1]);
    core = dotMatch[2];
  }

  const routeMatch = KNOWN_ROUTING_PREFIX.exec(core);
  if (routeMatch?.[1] && routeMatch[2] && KNOWN_MODEL_FAMILY_PREFIX.test(routeMatch[2])) {
    parts.push(routeMatch[1]);
    core = routeMatch[2];
  }

  return {
    routePrefix: parts.length > 0 ? parts.join("/") : null,
    core,
  };
}

function capitalizeToken(token: string): string {
  if (!token) return token;
  if (/^(?:gpt|glm|api|vl|moe)$/i.test(token)) return token.toUpperCase();
  if (/^[o134]\d*(?:-(?:mini|pro|preview))?$/i.test(token)) return token.toLowerCase();
  return token.charAt(0).toUpperCase() + token.slice(1);
}

function formatStandardSlug(core: string): string {
  const gptMatch = /^gpt-(\d+(?:\.\d+)?)(?:-(.+))?$/i.exec(core);
  if (gptMatch?.[1]) {
    const rest = gptMatch[2]
      ? gptMatch[2].split("-").filter(Boolean).map(capitalizeToken).join("-")
      : "";
    return rest ? `GPT-${gptMatch[1]}-${rest}` : `GPT-${gptMatch[1]}`;
  }

  const claudeModern = /^claude-(opus|sonnet|haiku)-(\d+)(?:[.-](\d{1,2}))?(?:-(\d{8}|.+))?$/i.exec(
    core,
  );
  if (claudeModern?.[1] && claudeModern[2]) {
    const family = capitalizeToken(claudeModern[1].toLowerCase());
    const version = claudeModern[3] ? `${claudeModern[2]}.${claudeModern[3]}` : claudeModern[2];
    const suffix =
      claudeModern[4] && !/^\d{8}$/.test(claudeModern[4])
        ? ` ${claudeModern[4].split("-").map(capitalizeToken).join(" ")}`
        : "";
    return `Claude ${family} ${version}${suffix}`;
  }

  const claudeLegacy = /^claude-(\d+)(?:[.-](\d{1,2}))?-(opus|sonnet|haiku)(?:-(\d{8}|.+))?$/i.exec(
    core,
  );
  if (claudeLegacy?.[1] && claudeLegacy[3]) {
    const family = capitalizeToken(claudeLegacy[3].toLowerCase());
    const version = claudeLegacy[2] ? `${claudeLegacy[1]}.${claudeLegacy[2]}` : claudeLegacy[1];
    const suffix =
      claudeLegacy[4] && !/^\d{8}$/.test(claudeLegacy[4])
        ? ` ${claudeLegacy[4].split("-").map(capitalizeToken).join(" ")}`
        : "";
    return `Claude ${version} ${family}${suffix}`;
  }

  const geminiMatch = /^gemini-(\d+(?:\.\d+)?)(?:-(.+))?$/i.exec(core);
  if (geminiMatch?.[1]) {
    const rest = geminiMatch[2]
      ? geminiMatch[2]
          .split("-")
          .filter((part) => Boolean(part) && !/^\d{8}$/.test(part))
          .map(capitalizeToken)
          .join(" ")
      : "";
    return rest ? `Gemini ${geminiMatch[1]} ${rest}` : `Gemini ${geminiMatch[1]}`;
  }

  const vendorPrefixes: ReadonlyArray<readonly [RegExp, string]> = [
    [/^grok-(.+)$/i, "Grok"],
    [/^deepseek-(.+)$/i, "DeepSeek"],
    [/^minimax-(.+)$/i, "MiniMax"],
    [/^kimi-(.+)$/i, "Kimi"],
    [/^doubao-(.+)$/i, "Doubao"],
    [/^glm-(.+)$/i, "GLM"],
    [/^qwen(\d+(?:\.\d+)?)-(.*)$/i, "Qwen$1"],
    [/^qwen-(.+)$/i, "Qwen"],
  ];

  for (const [pattern, label] of vendorPrefixes) {
    const match = pattern.exec(core);
    if (!match) continue;
    if (label === "Qwen$1" && match[1] !== undefined) {
      const rest = (match[2] ?? "").split("-").filter(Boolean).map(capitalizeToken).join(" ");
      return rest ? `Qwen${match[1]} ${rest}` : `Qwen${match[1]}`;
    }
    const tail = match[1];
    if (!tail) continue;
    const rest = tail.split("-").filter(Boolean).map(capitalizeToken).join(" ");
    return rest ? `${label} ${rest}` : label;
  }

  return core;
}

export function parseUsageModelDisplay(
  rawModel: string,
  _provider?: UsageProviderKind,
): UsageModelPresentation {
  const trimmed = rawModel.trim();
  if (!trimmed) {
    return { displayName: rawModel, routePrefix: null, vendorFamily: null };
  }
  const { routePrefix, core } = splitRouteAndCore(trimmed);
  const bracketMatch = /^(.+?)\[([a-z0-9]+)\]$/i.exec(core);
  const baseCore = bracketMatch?.[1] ?? core;
  const contextTag = bracketMatch?.[2] ? bracketMatch[2].toUpperCase() : null;
  const formatted = formatStandardSlug(baseCore);
  const displayName = contextTag ? `${formatted} (${contextTag})` : formatted;

  let vendorFamily: UsageModelVendorFamily | null = null;
  for (const [pattern, family] of MODEL_VENDOR_MATCHERS) {
    if (pattern.test(baseCore) || pattern.test(trimmed)) {
      vendorFamily = family;
      break;
    }
  }
  return { displayName, routePrefix, vendorFamily };
}

export const PLUS_USAGE_DISPLAY_PREFS_KEY = "plus.usage.displayPrefs";

export interface PlusUsageAccountPreference {
  readonly alias?: string;
  readonly hidden?: boolean;
  readonly hiddenWindows?: ReadonlyArray<string>;
}

export interface PlusUsageCardPreference {
  readonly hidden?: boolean;
  readonly accountOrder?: ReadonlyArray<string>;
  readonly accounts?: Readonly<Record<string, PlusUsageAccountPreference>>;
}

export interface PlusUsageDisplayPreferences {
  readonly providerOrder?: ReadonlyArray<string>;
  readonly cards?: Readonly<Record<string, PlusUsageCardPreference>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readPlusUsageDisplayPrefs(
  plusRecord: Readonly<Record<string, unknown>> | null | undefined,
): PlusUsageDisplayPreferences {
  const raw = plusRecord?.[PLUS_USAGE_DISPLAY_PREFS_KEY];
  if (!isRecord(raw)) return {};
  const providerOrder = Array.isArray(raw.providerOrder)
    ? raw.providerOrder.filter(
        (item): item is string => typeof item === "string" && item.length > 0,
      )
    : undefined;
  const rawCards = isRecord(raw.cards) ? raw.cards : undefined;
  const cards: Record<string, PlusUsageCardPreference> = {};
  if (rawCards) {
    for (const [cardKey, cardVal] of Object.entries(rawCards)) {
      if (!isRecord(cardVal)) continue;
      const hidden = cardVal.hidden === true ? true : undefined;
      const accountOrder = Array.isArray(cardVal.accountOrder)
        ? cardVal.accountOrder.filter((id): id is string => typeof id === "string" && id.length > 0)
        : undefined;
      const accounts: Record<string, PlusUsageAccountPreference> = {};
      if (isRecord(cardVal.accounts)) {
        for (const [accKey, accVal] of Object.entries(cardVal.accounts)) {
          if (!isRecord(accVal)) continue;
          const alias =
            typeof accVal.alias === "string" && accVal.alias.trim().length > 0
              ? accVal.alias.trim().slice(0, 80)
              : undefined;
          const accHidden = accVal.hidden === true ? true : undefined;
          const hiddenWindows = Array.isArray(accVal.hiddenWindows)
            ? accVal.hiddenWindows.filter(
                (win): win is string => typeof win === "string" && win.length > 0,
              )
            : undefined;
          if (alias || accHidden || (hiddenWindows && hiddenWindows.length > 0)) {
            accounts[accKey] = {
              ...(alias ? { alias } : {}),
              ...(accHidden ? { hidden: true } : {}),
              ...(hiddenWindows && hiddenWindows.length > 0 ? { hiddenWindows } : {}),
            };
          }
        }
      }
      if (hidden || (accountOrder && accountOrder.length > 0) || Object.keys(accounts).length > 0) {
        cards[cardKey] = {
          ...(hidden ? { hidden: true } : {}),
          ...(accountOrder && accountOrder.length > 0 ? { accountOrder } : {}),
          ...(Object.keys(accounts).length > 0 ? { accounts } : {}),
        };
      }
    }
  }
  return {
    ...(providerOrder && providerOrder.length > 0 ? { providerOrder } : {}),
    ...(Object.keys(cards).length > 0 ? { cards } : {}),
  };
}

export function applyCustomOrder<T>(
  items: ReadonlyArray<T>,
  getKey: (item: T) => string,
  order: ReadonlyArray<string> | undefined,
): T[] {
  if (!order || order.length === 0) return [...items];
  const rank = new Map(order.map((key, idx) => [key, idx] as const));
  return [...items].sort((a, b) => {
    const ra = rank.get(getKey(a));
    const rb = rank.get(getKey(b));
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return 0;
  });
}

export function moveOrderKey(
  currentKeys: ReadonlyArray<string>,
  targetKey: string,
  delta: -1 | 1,
): string[] | null {
  const index = currentKeys.indexOf(targetKey);
  if (index < 0) return null;
  const nextIndex = index + delta;
  if (nextIndex < 0 || nextIndex >= currentKeys.length) return null;
  const next = [...currentKeys];
  const [moved] = next.splice(index, 1);
  if (moved === undefined) return null;
  next.splice(nextIndex, 0, moved);
  return next;
}

export function clearHiddenPlusUsagePrefs(
  prefs: PlusUsageDisplayPreferences,
): PlusUsageDisplayPreferences {
  if (!prefs.cards) return prefs;
  const nextCards: Record<string, PlusUsageCardPreference> = {};
  for (const [driver, card] of Object.entries(prefs.cards)) {
    const nextAccounts: Record<string, PlusUsageAccountPreference> = {};
    if (card.accounts) {
      for (const [accKey, acc] of Object.entries(card.accounts)) {
        if (acc.alias) nextAccounts[accKey] = { alias: acc.alias };
      }
    }
    const hasAccounts = Object.keys(nextAccounts).length > 0;
    const hasOrder = Boolean(card.accountOrder && card.accountOrder.length > 0);
    if (hasAccounts || hasOrder) {
      nextCards[driver] = {
        ...(hasOrder ? { accountOrder: card.accountOrder } : {}),
        ...(hasAccounts ? { accounts: nextAccounts } : {}),
      };
    }
  }
  return {
    ...(prefs.providerOrder && prefs.providerOrder.length > 0
      ? { providerOrder: prefs.providerOrder }
      : {}),
    ...(Object.keys(nextCards).length > 0 ? { cards: nextCards } : {}),
  };
}

export function applyPlusLimitPreferences(
  accounts: ReadonlyArray<LimitAccount>,
  now: number,
  prefs: PlusUsageDisplayPreferences,
  showHidden: boolean,
): {
  readonly visiblePools: LimitPool[];
  readonly allOrderedPools: LimitPool[];
  readonly hiddenPoolCount: number;
} {
  const allOrderedPools = applyCustomOrder(
    collectLimitPools(accounts, now),
    (pool) => pool.driver,
    prefs.providerOrder,
  );
  const hiddenDrivers = new Set<string>();
  const filteredAccounts: LimitAccount[] = [];

  for (const account of accounts) {
    const cardPref = prefs.cards?.[account.driver];
    if (cardPref?.hidden) {
      hiddenDrivers.add(account.driver);
      if (!showHidden) continue;
    }
    const accPref = cardPref?.accounts?.[account.key];
    if (accPref?.hidden) {
      hiddenDrivers.add(account.driver);
      if (!showHidden) continue;
    }
    const alias = accPref?.alias?.trim();
    const hiddenWindows = new Set(accPref?.hiddenWindows ?? []);
    let windows = account.limits.windows;
    if (hiddenWindows.size > 0) {
      const remainingWindows = account.limits.windows.filter(
        (win) => !hiddenWindows.has(`${win.kind}:${win.id}`),
      );
      if (remainingWindows.length < account.limits.windows.length) {
        hiddenDrivers.add(account.driver);
      }
      if (!showHidden) windows = remainingWindows;
    }
    filteredAccounts.push({
      ...account,
      ...(alias ? { displayName: alias } : {}),
      limits: windows === account.limits.windows ? account.limits : { ...account.limits, windows },
    });
  }

  const rawVisiblePools = applyCustomOrder(
    collectLimitPools(filteredAccounts, now),
    (pool) => pool.driver,
    prefs.providerOrder,
  );

  const visiblePools = rawVisiblePools
    .filter((pool) => pool.windows.length > 0 || showHidden)
    .map((pool) => {
      const accountOrder = prefs.cards?.[pool.driver]?.accountOrder;
      if (!accountOrder || accountOrder.length === 0) return pool;
      return {
        ...pool,
        accounts: applyCustomOrder(pool.accounts, (acc) => acc.key, accountOrder),
        windows: pool.windows.map((win) => ({
          ...win,
          members: applyCustomOrder(win.members, (m) => m.account.key, accountOrder),
          columns: applyCustomOrder(win.columns, (col) => col.account.key, accountOrder),
        })),
      };
    });

  return {
    visiblePools,
    allOrderedPools,
    hiddenPoolCount: hiddenDrivers.size,
  };
}
