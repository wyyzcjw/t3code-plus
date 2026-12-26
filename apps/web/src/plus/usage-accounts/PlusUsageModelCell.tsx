import type { UsageProviderKind } from "@t3tools/contracts/usage";
import {
  parseUsageModelDisplay,
  type UsageModelVendorFamily,
} from "@t3tools/shared/plus/usageModelPresentation";
import type { ReactNode } from "react";

import { AntigravityIcon, ClaudeAI, CursorIcon, OpenAI } from "../../components/Icons";
import { cn } from "../../lib/utils";

function ModelVendorIcon({
  vendorFamily,
  fallbackIcon,
}: {
  readonly vendorFamily: UsageModelVendorFamily | null;
  readonly fallbackIcon: ReactNode;
}) {
  switch (vendorFamily) {
    case "openai":
      return <OpenAI className="size-3.5 shrink-0 text-foreground" aria-hidden />;
    case "claude":
      return <ClaudeAI className="size-3.5 shrink-0" aria-hidden />;
    case "gemini":
      return <AntigravityIcon className="size-3.5 shrink-0" aria-hidden />;
    case "cursor":
      return <CursorIcon className="size-3.5 shrink-0 text-foreground" aria-hidden />;
    default:
      return <>{fallbackIcon}</>;
  }
}

export function PlusUsageModelCell({
  rawModel,
  provider,
  harnessLabel,
  harnessColor,
  fallbackIcon,
  hasBar,
  onSelect,
}: {
  readonly rawModel: string;
  readonly provider: UsageProviderKind;
  readonly harnessLabel: string;
  readonly harnessColor: string;
  readonly fallbackIcon: ReactNode;
  readonly hasBar: boolean;
  readonly onSelect: () => void;
}) {
  const presentation = parseUsageModelDisplay(rawModel, provider);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex items-start gap-2.5 text-left text-foreground outline-none after:absolute after:inset-0",
        !hasBar && "py-1",
      )}
    >
      <span className="mt-0.5 inline-flex shrink-0">
        <ModelVendorIcon vendorFamily={presentation.vendorFamily} fallbackIcon={fallbackIcon} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline gap-1.5">
          <span className="font-medium text-foreground">{presentation.displayName}</span>
          {presentation.routePrefix ? (
            <span className="font-mono text-2xs text-muted-foreground">
              {presentation.routePrefix}
            </span>
          ) : null}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span
            aria-hidden
            className="size-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: harnessColor }}
          />
          <span>{harnessLabel}</span>
        </span>
      </span>
    </button>
  );
}
