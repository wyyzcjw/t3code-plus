import { THEME_CSS_MAX_LENGTH } from "@t3tools/contracts";
import { getThemeModes } from "@t3tools/shared/themeFile";
import { describe, expect, it } from "vite-plus/test";

import chatgptAppThemeFile from "./chatgpt-app.json";
import {
  CHATGPT_THEME_CSS,
  CHATGPT_THEME_DEFINITION,
  CHATGPT_THEME_ID,
  compactThemeCss,
  stripCompanionLayer,
} from "./chatgptTheme";
import { decideChatgptThemeAction } from "./chatgptThemeController";

describe("chatgpt theme file", () => {
  it("parses through the official theme mechanism with both appearances", () => {
    expect(CHATGPT_THEME_DEFINITION.id).toBe(CHATGPT_THEME_ID);
    expect(CHATGPT_THEME_DEFINITION.label).toBe("ChatGPT App");
    expect(getThemeModes(CHATGPT_THEME_DEFINITION)).toEqual(["light", "dark"]);
  });

  it("keeps the shipped CSS well under the host limit", () => {
    // Source CSS is 99,885 chars; stripping the companion layer and
    // compacting lands near 62k, leaving real headroom for upstream syncs.
    expect(chatgptAppThemeFile.css.length).toBe(99_885);
    expect(CHATGPT_THEME_CSS.length).toBeLessThanOrEqual(THEME_CSS_MAX_LENGTH);
    expect(CHATGPT_THEME_CSS.length).toBeLessThan(70_000);
  });

  it("strips enhancer companion styles but keeps upstream-DOM layers", () => {
    // E10 owns sidebar search / new-chat layout and styling (section 3.2);
    // no .t3e-sb-* / .t3e-new-chat-* rules may ride along in the theme.
    expect(CHATGPT_THEME_CSS).not.toContain(".t3e-sb-");
    expect(CHATGPT_THEME_CSS).not.toContain(".t3e-new-chat-");
    expect(CHATGPT_THEME_CSS).not.toContain(".t3e-launcher-search");
    // .t3e-diff-card itself only survives as a :not(:has(...)) guard in
    // Layer 2; its companion style definitions are gone.
    expect(CHATGPT_THEME_CSS).not.toContain(".t3e-diff-card{");
    expect(CHATGPT_THEME_CSS).not.toContain(".t3e-diff-line");
    expect(CHATGPT_THEME_CSS).not.toContain(".t3e-fe-file-row");
    expect(CHATGPT_THEME_CSS).not.toContain(".t3e-nc-");
    // A few .t3e-* selectors remain inside mixed adapter rules (e.g.
    // .t3e-fc-stats next to upstream diff-stat selectors); they match
    // nothing until a Plus feature reuses those class names.
    // Layer 1/2 and the 0.1.14 adapters style upstream DOM and stay.
    expect(CHATGPT_THEME_CSS).toContain("/* === LAYER 1:");
    expect(CHATGPT_THEME_CSS).toContain("/* === LAYER 2:");
    expect(CHATGPT_THEME_CSS).toContain("[data-pull-request-summary-scroll]");
    expect(CHATGPT_THEME_CSS).toContain('[data-testid="sidebar-row-card"]');
  });

  it("compactThemeCss is idempotent and preserves strings and selector spaces", () => {
    expect(compactThemeCss(CHATGPT_THEME_CSS)).toBe(CHATGPT_THEME_CSS);
    expect(
      compactThemeCss(
        '/* drop */ a  :hover , b   >   c {\n  content: "x  ,  y" ;\n  width: calc(1px  +  2px) ;\n}\n@media screen and  (min-width: 1px) { a{ color:red } }',
      ),
    ).toBe(
      'a :hover,b > c{content: "x  ,  y";width: calc(1px + 2px);}@media screen and (min-width: 1px){a{color:red}}',
    );
    expect(compactThemeCss("/* === LAYER 2: x === */ a { b: c }")).toBe(
      "/* === LAYER 2: x === */ a{b: c}",
    );
  });

  it("stripCompanionLayer leaves CSS without the markers untouched", () => {
    expect(stripCompanionLayer("a { color: red }")).toBe("a { color: red }");
  });
});

describe("decideChatgptThemeAction", () => {
  const base = {
    enabled: true,
    previousEnabled: null,
    state: null,
    currentThemeId: null,
    halvesIncludeChatgpt: false,
    hasStoredPreference: false,
  } as const;

  it("default-enables on a fresh client with no stored preference", () => {
    expect(decideChatgptThemeAction(base)).toBe("apply");
  });

  it("does not override an existing manual pick on first run", () => {
    expect(
      decideChatgptThemeAction({ ...base, currentThemeId: "grove", hasStoredPreference: true }),
    ).toBe("none");
    expect(decideChatgptThemeAction({ ...base, hasStoredPreference: true })).toBe("none");
    expect(
      decideChatgptThemeAction({
        ...base,
        state: "manual",
        currentThemeId: "grove",
        hasStoredPreference: true,
      }),
    ).toBe("none");
  });

  it("re-applies on an explicit off -> on toggle or after an off-fallback", () => {
    expect(
      decideChatgptThemeAction({
        ...base,
        previousEnabled: false,
        state: "manual",
        currentThemeId: "grove",
        hasStoredPreference: true,
      }),
    ).toBe("apply");
    expect(
      decideChatgptThemeAction({ ...base, state: "off-fallback", hasStoredPreference: true }),
    ).toBe("apply");
  });

  it("falls back only when the theme is active and the switch goes off", () => {
    expect(
      decideChatgptThemeAction({ ...base, enabled: false, currentThemeId: CHATGPT_THEME_ID }),
    ).toBe("fallback");
    expect(decideChatgptThemeAction({ ...base, enabled: false, halvesIncludeChatgpt: true })).toBe(
      "fallback",
    );
    expect(decideChatgptThemeAction({ ...base, enabled: false, currentThemeId: "grove" })).toBe(
      "none",
    );
  });

  it("does nothing when already active", () => {
    expect(decideChatgptThemeAction({ ...base, currentThemeId: CHATGPT_THEME_ID })).toBe("none");
    expect(decideChatgptThemeAction({ ...base, halvesIncludeChatgpt: true })).toBe("none");
  });
});
