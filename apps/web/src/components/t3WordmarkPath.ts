/** The TPlus "T+" mark, in the 15.5309 37 94.3941 56.96 view box. Shared with canvas renderers. */
export const T3_WORDMARK_VIEWBOX = {
  x: 15.5309,
  y: 37,
  width: 94.3941,
  height: 56.96,
} as const;

// TPlus Code: the T+ mark (T3Wordmark.tsx, view box 0 0 725 462) fitted into the upstream
// T3 view box so every Wrapped renderer keeps its geometry. Never restore the T3 glyphs.
export const T3_WORDMARK_PATH =
  "M18.0353 37H68.5842V48.7126H50.0907V93.96H37.1453V48.7126H18.0353ZM83.0092 44.2741H93.2422V58.4525H107.4206V68.9321H93.2422V83.8502H83.0092V68.9321H68.9541V58.4525H83.0092Z";
