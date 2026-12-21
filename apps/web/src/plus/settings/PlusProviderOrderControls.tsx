import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { useGT } from "gt-react";

import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";

export function PlusProviderOrderControls({
  canMoveUp,
  canMoveDown,
  disabled,
  onMoveUp,
  onMoveDown,
}: {
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly disabled: boolean;
  readonly onMoveUp: () => void;
  readonly onMoveDown: () => void;
}) {
  const gt = useGT();
  return (
    <div className="inline-flex items-center gap-0.5" data-plus-provider-order-controls="true">
      <SharedTooltipTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost-muted"
            disabled={disabled || !canMoveUp}
            onClick={onMoveUp}
            aria-label={gt`Move provider up`}
          >
            <ArrowUpIcon />
          </Button>
        }
        label={gt`Move provider up`}
      />
      <SharedTooltipTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost-muted"
            disabled={disabled || !canMoveDown}
            onClick={onMoveDown}
            aria-label={gt`Move provider down`}
          >
            <ArrowDownIcon />
          </Button>
        }
        label={gt`Move provider down`}
      />
    </div>
  );
}
