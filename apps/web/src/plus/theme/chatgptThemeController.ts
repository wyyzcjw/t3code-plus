// E1 switch controller: syncs the theme gate with plus.theme.chatgpt and
// applies / rolls back the theme immediately (no refresh). Manual theme
// picks are never overridden; semantics in README.md.
import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";

import {
  getThemeSnapshot,
  readThemeHalvesRaw,
  refreshTheme,
  setTheme,
  setThemeHalf,
  subscribeRenderedAppearance,
} from "../../hooks/useTheme";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { themeServerSettingsAtom } from "../../state/server";
import { getThemeDefinition } from "../../themePalette";
import { isPlusEnabled } from "../registry";
import { CHATGPT_THEME_ID, isChatgptThemeEnabled, setChatgptThemeEnabled } from "./chatgptTheme";

export type ChatgptThemeState = "applied" | "manual" | "off-fallback" | null;

const STATE_STORAGE_KEY = "plus:theme:chatgpt-state";
const THEME_PREFERENCE_STORAGE_KEY = "t3code:theme";

export function decideChatgptThemeAction(input: {
  readonly enabled: boolean;
  /** Switch value seen earlier this session; null on the first settings read. */
  readonly previousEnabled: boolean | null;
  readonly state: ChatgptThemeState;
  readonly currentThemeId: string | null;
  readonly halvesIncludeChatgpt: boolean;
  readonly hasStoredPreference: boolean;
}): "apply" | "fallback" | "none" {
  const isActive = input.currentThemeId === CHATGPT_THEME_ID || input.halvesIncludeChatgpt;
  if (!input.enabled) return isActive ? "fallback" : "none";
  if (isActive) return "none";
  // An explicit off -> on toggle in this session is the user asking for the
  // theme back, so it wins over an earlier manual pick.
  if (input.previousEnabled === false) return "apply";
  // We removed it when the switch went off (possibly in another client);
  // the switch being on again means it should come back.
  if (input.state === "off-fallback") return "apply";
  // First Plus run on this client: default-enable only when the user has
  // never picked a theme. An existing pick (including stock) is manual.
  if (input.state === null && !input.hasStoredPreference) return "apply";
  return "none";
}

function readState(): ChatgptThemeState {
  try {
    const raw = window.localStorage.getItem(STATE_STORAGE_KEY);
    return raw === "applied" || raw === "manual" || raw === "off-fallback" ? raw : null;
  } catch {
    return null;
  }
}

function writeState(state: Exclude<ChatgptThemeState, null>): void {
  try {
    window.localStorage.setItem(STATE_STORAGE_KEY, state);
  } catch {
    // Best effort; the next settings read re-derives from the active theme.
  }
}

function hasStoredPreference(): boolean {
  try {
    return window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function currentThemeId(): string | null {
  return getThemeDefinition(getThemeSnapshot().theme)?.id ?? null;
}

function halvesIncludeChatgpt(): boolean {
  const halves = readThemeHalvesRaw();
  return halves.light === CHATGPT_THEME_ID || halves.dark === CHATGPT_THEME_ID;
}

function isChatgptActive(): boolean {
  return currentThemeId() === CHATGPT_THEME_ID || halvesIncludeChatgpt();
}

/** Stock theme in the current appearance mode; keeps a non-ChatGPT half. */
function fallbackToStock(): boolean {
  const halves = readThemeHalvesRaw();
  const keepHalves = (["light", "dark"] as const).filter(
    (mode) => halves[mode] !== undefined && halves[mode] !== CHATGPT_THEME_ID,
  );
  let ok = true;
  if (currentThemeId() === CHATGPT_THEME_ID) {
    // setTheme clears the half mix; restore the halves that were not ours.
    ok = setTheme(getThemeSnapshot().appearanceMode);
    for (const mode of keepHalves) ok = setThemeHalf(mode, halves[mode]!) && ok;
  } else {
    for (const mode of ["light", "dark"] as const) {
      if (halves[mode] === CHATGPT_THEME_ID) ok = setThemeHalf(mode, null) && ok;
    }
  }
  return ok;
}

export function startPlusChatgptTheme(): () => void {
  if (typeof window === "undefined") return () => {};
  let previousEnabled: boolean | null = null;
  let applying = false;

  const syncFromSettings = () => {
    const settings = appAtomRegistry.get(themeServerSettingsAtom);
    // Before the server config lands the atom yields the defaults (switch
    // on). Acting on that could re-apply a theme the user turned off, so
    // wait for real settings; the gate cache covers first paint.
    if (settings === DEFAULT_SERVER_SETTINGS) return;
    const enabled = isPlusEnabled(settings.plus, "plus.theme.chatgpt");
    const action = decideChatgptThemeAction({
      enabled,
      previousEnabled,
      state: readState(),
      currentThemeId: currentThemeId(),
      halvesIncludeChatgpt: halvesIncludeChatgpt(),
      hasStoredPreference: hasStoredPreference(),
    });
    previousEnabled = enabled;
    const gateChanged = isChatgptThemeEnabled() !== enabled;
    setChatgptThemeEnabled(enabled);
    applying = true;
    try {
      if (action === "apply") {
        if (setTheme(CHATGPT_THEME_ID)) writeState("applied");
      } else if (action === "fallback") {
        if (fallbackToStock()) writeState("off-fallback");
      } else if (enabled && isChatgptActive()) {
        writeState("applied");
      } else if (enabled && readState() === null) {
        writeState("manual");
      }
      // Repaint so a gate change alone (theme already selected) takes effect.
      if (gateChanged && action === "none") refreshTheme({ preservePreview: true });
    } finally {
      applying = false;
    }
  };

  // A theme change we did not make, while the switch is on, is a manual
  // pick: record it so reloads and settings pushes do not override it.
  const trackManualPick = () => {
    if (applying || previousEnabled !== true) return;
    if (isChatgptActive()) {
      if (readState() !== "applied") writeState("applied");
    } else if (readState() === "applied") {
      writeState("manual");
    }
  };

  const unsubscribes = [
    appAtomRegistry.subscribe(themeServerSettingsAtom, syncFromSettings),
    subscribeRenderedAppearance(trackManualPick),
  ];
  syncFromSettings();
  return () => {
    for (const unsubscribe of unsubscribes) unsubscribe();
  };
}
