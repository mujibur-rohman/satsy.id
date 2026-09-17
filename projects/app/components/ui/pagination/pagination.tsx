"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { type DropdownPosition } from "../dropdown";
import PaginationLimitSelector from "./pagination-limit-selector";
import PaginationNavButton from "./pagination-nav-button";
import PaginationPageNumber from "./pagination-page-number";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const PaginationType = {
  Numbers: "numbers",
  Label: "label",
} as const;
export type PaginationType = (typeof PaginationType)[keyof typeof PaginationType];

export const PaginationPosition = {
  Center: "center",
  Left: "left",
  Right: "right",
} as const;
export type PaginationPosition = (typeof PaginationPosition)[keyof typeof PaginationPosition];

// ─── Page range algorithm ───────────────────────────────────────────────────
// Not a port of Figma's static 5-item demo (`1, 2, …, 7, 8` for page 2 of 8) —
// same "real component, not a static preview" call as `CheckboxTree`. That
// demo doesn't correspond to any single sibling/boundary formula (verified by
// hand against the standard "boundary + siblings + ellipsis" algorithm used
// by most pagination implementations), so rather than reverse-engineer one
// exact-but-arbitrary formula to match one static screenshot, this uses the
// well-known, easily-audited version of that algorithm: always show the first
// and last page, `siblingCount` pages either side of the current page, and
// collapse any gap into a single ellipsis.

type PageItem = number | "ellipsis";

function range(start: number, end: number): number[] {
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function getPageRange(
  page: number,
  totalPages: number,
  siblingCount: number,
): PageItem[] {
  const totalPageNumbers = siblingCount * 2 + 5; // first + last + current + 2×siblings + 2 ellipsis slots (upper bound)
  if (totalPages <= totalPageNumbers) {
    return range(1, totalPages);
  }

  const leftSiblingIndex = Math.max(page - siblingCount, 1);
  const rightSiblingIndex = Math.min(page + siblingCount, totalPages);

  const showLeftEllipsis = leftSiblingIndex > 2;
  const showRightEllipsis = rightSiblingIndex < totalPages - 1;

  if (!showLeftEllipsis && showRightEllipsis) {
    const leftItemCount = 3 + 2 * siblingCount;
    return [...range(1, leftItemCount), "ellipsis", totalPages];
  }

  if (showLeftEllipsis && !showRightEllipsis) {
    const rightItemCount = 3 + 2 * siblingCount;
    return [
      1,
      "ellipsis",
      ...range(totalPages - rightItemCount + 1, totalPages),
    ];
  }

  return [
    1,
    "ellipsis",
    ...range(leftSiblingIndex, rightSiblingIndex),
    "ellipsis",
    totalPages,
  ];
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PaginationProps extends React.HTMLAttributes<HTMLElement> {
  /** 1-indexed current page. */
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  type?: PaginationType;
  position?: PaginationPosition;
  /** Page numbers shown on each side of the current page before collapsing into an ellipsis. `Numbers` type only. */
  siblingCount?: number;
  /** Overrides the `"Page n of m"` copy. `Label` type only. */
  getPageLabel?: (page: number, totalPages: number) => string;
  /**
   * Current page size. Pass together with `onLimitChange` to render the
   * "Per page" selector; omitted (the default), the selector doesn't render
   * and `Pagination` behaves exactly as before — fully backward compatible.
   */
  limit?: number;
  /** Selectable page-size options for the "Per page" selector. Defaults to `[10, 20, 50, 100]`. */
  limitOptions?: number[];
  /**
   * Called when the user picks a new page size. `Pagination` is a controlled
   * component and does not reset `page` itself — the caller's handler should
   * set `page` back to `1` alongside `limit`, mirroring how `onPageChange`
   * is already handled by the caller.
   */
  onLimitChange?: (limit: number) => void;
  /**
   * Where the "Per page" options menu opens relative to its trigger.
   * Defaults to opening upward (`TopLeft`) since `Pagination` is almost
   * always docked to the bottom of a table/page. Override for a `Pagination`
   * pinned near the top of a scroll container instead.
   */
  limitDropdownPosition?: DropdownPosition;
  className?: string;
  id?: string;
}

const defaultGetPageLabel = (page: number, totalPages: number) =>
  `Page ${page} of ${totalPages}`;

const defaultLimitOptions = [10, 20, 50, 100];

// ─── Component ────────────────────────────────────────────────────────────────

export const Pagination = React.forwardRef<HTMLElement, PaginationProps>(
  (
    {
      page,
      totalPages,
      onPageChange,
      type = PaginationType.Numbers,
      position = PaginationPosition.Center,
      siblingCount = 1,
      getPageLabel = defaultGetPageLabel,
      limit,
      limitOptions = defaultLimitOptions,
      onLimitChange,
      limitDropdownPosition,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const canGoBack = page > 1;
    const canGoForward = page < totalPages;

    const renderNavButton = (direction: "back" | "forward") => {
      const disabled = direction === "back" ? !canGoBack : !canGoForward;
      return (
        <PaginationNavButton
          key={direction}
          aria-label={direction === "back" ? "Previous page" : "Next page"}
          disabled={disabled}
          onClick={() =>
            onPageChange(direction === "back" ? page - 1 : page + 1)
          }
          direction={direction}
          hasStroke={false}
          hasText={false}
          className={!disabled ? "hover:bg-bg-200" : ""}
        />
      );
    };

    const carets = (
      <div className="flex shrink-0 items-center gap-1">
        {renderNavButton("back")}
        {renderNavButton("forward")}
      </div>
    );

    const content =
      type === PaginationType.Numbers ? (
        <div className="flex shrink-0 items-center gap-2">
          {getPageRange(page, totalPages, siblingCount).map((item, index) =>
            item === "ellipsis" ? (
              // eslint-disable-next-line react/no-array-index-key
              <span
                key={`ellipsis-${index}`}
                className="grid size-9 shrink-0 place-items-center text-paragraph-s font-medium text-text-tertiary"
              >
                ...
              </span>
            ) : (
              <PaginationPageNumber
                key={item}
                number={item}
                state={item === page ? "active-square" : "default"}
                aria-current={item === page ? "page" : undefined}
                onClick={() => onPageChange(item)}
                className={cn(item !== page && "hover:!bg-bg-100")}
              />
            ),
          )}
        </div>
      ) : (
        <p className="shrink-0 text-paragraph-s font-medium text-text-secondary">
          {getPageLabel(page, totalPages)}
        </p>
      );

    const showLimitSelector = limit !== undefined && !!onLimitChange;

    const leftCluster = showLimitSelector ? (
      <div className="flex min-w-0 items-center gap-4">
        <PaginationLimitSelector
          limit={limit as number}
          limitOptions={limitOptions}
          onLimitChange={onLimitChange as (limit: number) => void}
          dropdownPosition={limitDropdownPosition}
        />
        <div aria-hidden="true" className="h-8 w-px shrink-0 bg-border-100" />
        {content}
      </div>
    ) : (
      content
    );

    return (
      <nav
        ref={ref}
        {...props}
        id={id}
        aria-label="Pagination"
        className={cn(
          "flex w-full items-center justify-between gap-4",
          className,
        )}
      >
        {position === PaginationPosition.Center && renderNavButton("back")}
        {position === PaginationPosition.Right && carets}
        {leftCluster}
        {position === PaginationPosition.Left && carets}
        {position === PaginationPosition.Center && renderNavButton("forward")}
      </nav>
    );
  },
);

Pagination.displayName = "Pagination";

export default Pagination;
