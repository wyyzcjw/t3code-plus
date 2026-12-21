import { SearchIcon, XIcon } from "lucide-react";
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from "react";

import { Button } from "../../components/ui/button";
import { SidebarInput } from "../../components/ui/sidebar";
import { cn } from "../../lib/utils";
import { textDirection } from "../../textDirection";

export interface PlusSearchFieldProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onFocus?: (() => void) | undefined;
  readonly onKeyDown?: ((event: ReactKeyboardEvent<HTMLInputElement>) => void) | undefined;
  readonly onClear?: (() => void) | undefined;
  readonly inputRef?: RefObject<HTMLInputElement | null> | undefined;
  readonly placeholder: string;
  readonly ariaLabel: string;
  readonly clearLabel: string;
  /** Combobox wiring when the field drives a results listbox. */
  readonly resultsVisible?: boolean | undefined;
  readonly resultsId?: string | undefined;
  readonly activeResultId?: string | undefined;
  readonly className?: string | undefined;
}

export function PlusSearchField({
  value,
  onChange,
  onFocus,
  onKeyDown,
  onClear,
  inputRef,
  placeholder,
  ariaLabel,
  clearLabel,
  resultsVisible,
  resultsId,
  activeResultId,
  className,
}: PlusSearchFieldProps) {
  const isCombobox = resultsId !== undefined;
  return (
    <div
      data-plus-search-field=""
      className={cn(
        "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg bg-transparent ps-2.5 pe-2 text-(length:--plus-label-size) leading-5 text-(--plus-ink-2)",
        "transition-colors hover:bg-(--plus-hover) hover:text-foreground focus-within:bg-(--plus-hover) focus-within:text-foreground focus-within:ring-1 focus-within:ring-inset focus-within:ring-border",
        className,
      )}
    >
      <SearchIcon aria-hidden className="size-4 shrink-0 text-(--plus-color-text-muted)" />
      <SidebarInput
        ref={inputRef}
        nativeInput
        type="search"
        dir={textDirection(value) ?? "auto"}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={ariaLabel}
        {...(isCombobox
          ? {
              role: "combobox" as const,
              "aria-autocomplete": "list" as const,
              "aria-expanded": resultsVisible ?? false,
              "aria-controls": resultsVisible ? resultsId : undefined,
              "aria-activedescendant": activeResultId,
            }
          : {})}
        className="min-w-0 flex-1 [&_input::-webkit-search-cancel-button]:hidden"
      />
      {onClear && value.length > 0 ? (
        <Button
          type="button"
          size="icon-micro"
          variant="ghost-muted"
          className="shrink-0"
          aria-label={clearLabel}
          onClick={() => {
            onClear();
            inputRef?.current?.focus();
          }}
        >
          <XIcon aria-hidden className="size-3" />
        </Button>
      ) : null}
    </div>
  );
}
