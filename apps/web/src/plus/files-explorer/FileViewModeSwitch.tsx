/** E8 Changes/Preview/Source segmented switch; rendered/source route through the upstream rendered-preference setter. */
import { T, useGT } from "gt-react";

import { cn } from "../../lib/utils";
import type { FileComparison } from "./comparisonStore";
import { resolveFileViewModes, type FileViewMode } from "./filesExplorer.logic";

export function FileViewModeSwitch(props: {
  readonly comparison: FileComparison;
  readonly canRender: boolean;
  /** Upstream rendered toggle state; decides rendered vs source highlight. */
  readonly rendered: boolean;
  readonly onSelectMode: (mode: FileViewMode) => void;
}) {
  const gt = useGT();
  const { comparison } = props;
  if (comparison.hasDiff === false) return null;
  const modes = resolveFileViewModes({
    canRender: props.canRender,
    isDeleted: comparison.isDeleted,
    textDiff: comparison.textDiff,
  });
  const selected: FileViewMode =
    comparison.mode === "diff"
      ? "diff"
      : comparison.textDiff === false && !props.canRender
        ? "rendered"
        : props.rendered
          ? "rendered"
          : "source";
  const label = (mode: FileViewMode) =>
    mode === "diff" ? <T>Changes</T> : mode === "rendered" ? <T>Preview</T> : <T>Source</T>;
  return (
    <div
      role="group"
      aria-label={gt`File view mode`}
      data-plus-file-view-mode={selected}
      className="flex shrink-0 items-center gap-0.5 rounded-(--plus-radius-control) border border-border/60 p-0.5 text-xs"
    >
      {modes.map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={selected === mode}
          data-plus-file-view={mode}
          className={cn(
            "rounded-md px-2 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            selected === mode
              ? "bg-accent text-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
          onClick={() => props.onSelectMode(mode)}
        >
          {label(mode)}
        </button>
      ))}
    </div>
  );
}
