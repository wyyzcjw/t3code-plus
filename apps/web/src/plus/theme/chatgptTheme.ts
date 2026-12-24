// E1 ChatGPT App theme, copied from Barometer-2002/t3code-enhancer v0.2.8
// with the user's confirmation; provenance and transforms in README.md.
// Ships through the official theme mechanism (parseThemeFile); at load the
// companion layer is stripped and the CSS compacted under the host limit.
import { parseThemeFile } from "@t3tools/shared/themeFile";
import type { ThemeDefinition } from "@t3tools/shared/themePalettes";

import chatgptAppThemeFile from "./chatgpt-app.json";

export const CHATGPT_THEME_ID = "chatgpt-app";

const COMPANION_LAYER_START = "/* === LAYER 3: ENHANCER";
const ADAPTER_LAYER_START = "/* === LAYER 3: T3 CODE";

/** Removes the enhancer companion layer (3.1-3.6); keeps the 0.1.14 adapters. */
export function stripCompanionLayer(css: string): string {
  const start = css.indexOf(COMPANION_LAYER_START);
  const end = css.indexOf(ADAPTER_LAYER_START);
  if (start < 0 || end < start) return css;
  return css.slice(0, start) + css.slice(end);
}

/**
 * Port of enhancer's compactThemeCss: drops comments (keeping LAYER boundary
 * markers) and folds whitespace. String contents are preserved, and spaces
 * before `:`, `>`, `+`, `~`, `(` are kept because they carry meaning in
 * selectors and calc(). Idempotent.
 */
export function compactThemeCss(css: string): string {
  const NO_SPACE_AFTER = "{};,(";
  const NO_SPACE_BEFORE = "{};,)";
  let out = "";
  let space = false;
  let afterPunct = true;
  const emit = (token: string, punct: boolean) => {
    if (space && !afterPunct && !NO_SPACE_BEFORE.includes(token[0]!)) out += " ";
    space = false;
    out += token;
    afterPunct = punct;
  };
  let i = 0;
  while (i < css.length) {
    const c = css[i]!;
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      const stop = end < 0 ? css.length : end + 2;
      const comment = css.slice(i, stop);
      if (comment.startsWith("/* === LAYER")) emit(comment, false);
      else space = true;
      i = stop;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c) j += css[j] === "\\" ? 2 : 1;
      const stop = Math.min(j + 1, css.length);
      emit(css.slice(i, stop), false);
      i = stop;
    } else if (c === "\\") {
      emit(css.slice(i, i + 2), false);
      i += 2;
    } else if (/\s/.test(c)) {
      space = true;
      i += 1;
    } else {
      emit(c, NO_SPACE_AFTER.includes(c));
      i += 1;
    }
  }
  return out;
}

export const CHATGPT_THEME_CSS = compactThemeCss(stripCompanionLayer(chatgptAppThemeFile.css));

export const CHATGPT_THEME_DEFINITION: ThemeDefinition = parseThemeFile({
  ...chatgptAppThemeFile,
  id: CHATGPT_THEME_ID,
  css: CHATGPT_THEME_CSS,
});

// The plus.theme.chatgpt switch lives in server settings, which arrive after
// first paint. The gate defaults to the registry default (on) and seeds from
// the last known value in localStorage so a disabled theme does not flash;
// the controller (chatgptThemeController.ts) keeps it in sync with settings.
const ENABLED_CACHE_KEY = "plus:theme:chatgpt-enabled";

function readCachedEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(ENABLED_CACHE_KEY) !== "false";
  } catch {
    return true;
  }
}

let chatgptThemeEnabled = readCachedEnabled();
const enabledListeners = new Set<() => void>();

export function isChatgptThemeEnabled(): boolean {
  return chatgptThemeEnabled;
}

export function setChatgptThemeEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ENABLED_CACHE_KEY, String(enabled));
  } catch {
    // Cache only; settings remain the source of truth.
  }
  if (chatgptThemeEnabled === enabled) return;
  chatgptThemeEnabled = enabled;
  for (const listener of enabledListeners) listener();
}

export function subscribeChatgptThemeEnabled(listener: () => void): () => void {
  enabledListeners.add(listener);
  return () => {
    enabledListeners.delete(listener);
  };
}
