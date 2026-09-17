"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { Dropdown, DropdownPosition, type DropdownMenuGroup } from "../dropdown";

// Same glyph as Dropdown's local ChevronDownIcon — kept local rather than
// shared since neither component exports its icon today.
function CaretDownIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4 6L8 10L12 6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface PaginationLimitSelectorProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Current page size. */
  limit: number;
  /** Selectable page-size options. */
  limitOptions: number[];
  onLimitChange: (limit: number) => void;
  disabled?: boolean;
  className?: string;
  /**
   * Where the options menu opens relative to the trigger. Defaults to
   * `TopLeft` — `Pagination` is almost always docked to the bottom of a
   * table/page, so opening downward would routinely clip against the
   * viewport (`Dropdown` has no auto-flip; this is a static choice).
   */
  dropdownPosition?: DropdownPosition;
}

export const PaginationLimitSelector = React.forwardRef<
  HTMLDivElement,
  PaginationLimitSelectorProps
>(({
  limit,
  limitOptions,
  onLimitChange,
  disabled,
  className,
  dropdownPosition = DropdownPosition.TopLeft,
  ...props
}, ref) => {
  const groups: DropdownMenuGroup[] = [
    {
      items: limitOptions.map((option) => ({
        id: String(option),
        label: String(option),
        onSelect: () => onLimitChange(option),
      })),
    },
  ];

  return (
    <div
      ref={ref}
      {...props}
      className={cn("flex shrink-0 items-center gap-2", className)}
    >
      <span className="shrink-0 text-paragraph-s font-medium text-text-secondary">
        Per page:
      </span>
      <Dropdown
        groups={groups}
        disabled={disabled}
        position={dropdownPosition}
        menuClassName="w-[70px]"
        trigger={
          <button
            type="button"
            aria-label={`Items per page: ${limit}`}
            className={cn(
              "group flex w-[70px] shrink-0 items-center justify-between gap-2",
              "rounded-md border border-border-200 bg-bg-0 px-3 py-2 shadow-button",
              "font-arimo text-paragraph-m text-text-primary",
              "transition-colors duration-150 ease-in-out hover:border-border-200-hover",
              "disabled:cursor-not-allowed disabled:opacity-50",
            )}
          >
            <span aria-hidden="true">{limit}</span>
            <CaretDownIcon className="size-5 shrink-0 text-icon-400 transition-transform duration-150 group-aria-expanded:rotate-180" />
          </button>
        }
      />
    </div>
  );
});

PaginationLimitSelector.displayName = "PaginationLimitSelector";

export default PaginationLimitSelector;
