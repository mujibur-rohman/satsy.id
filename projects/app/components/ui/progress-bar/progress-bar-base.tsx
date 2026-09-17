"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const ProgressBarBaseColor = {
  DefaultPrimary: "default-primary",
  BaseGray: "base-gray",
  Error: "error",
  Success: "success",
} as const;
export type ProgressBarBaseColor = (typeof ProgressBarBaseColor)[keyof typeof ProgressBarBaseColor];

// ─── Config ───────────────────────────────────────────────────────────────────

const FILL_COLOR_CLASSES: Record<ProgressBarBaseColor, string> = {
  [ProgressBarBaseColor.DefaultPrimary]: "bg-primary-500",
  [ProgressBarBaseColor.BaseGray]: "bg-foreground-01",
  [ProgressBarBaseColor.Error]: "bg-error-500",
  [ProgressBarBaseColor.Success]: "bg-success-500",
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ProgressBarBaseProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "color"> {
  /** Percent complete, 0–100. Clamped internally — out-of-range values never overflow or invert the fill. Not fixed to Figma's 10-through-100-by-10 demo — any value works, same "real component, not a port of the static preview" reasoning as `Pagination`'s page range and `Stepper`'s step count. */
  value: number;
  color?: ProgressBarBaseColor;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────
// The bare track + fill, with no label/hint/percentage rows — the piece
// `ProgressBar` composes into its `Vertical`/`Horizontal` layouts. Exposed
// standalone for call-sites that just need a plain progress bar, same
// "base component, also used inside the composite" relationship as
// `PaginationNavButton`/`PaginationPageNumber` to `Pagination`.

export const ProgressBarBase = React.forwardRef<
  HTMLDivElement,
  ProgressBarBaseProps
>(
  (
    { value, color = ProgressBarBaseColor.DefaultPrimary, className, id, ...props },
    ref,
  ) => {
    const clamped = Math.min(100, Math.max(0, value));

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className={cn(
          "h-1.5 w-full overflow-hidden rounded-full bg-bg-100",
          className,
        )}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-200 ease-out",
            FILL_COLOR_CLASSES[color],
          )}
          style={{ width: `${clamped}%` }}
        />
      </div>
    );
  },
);

ProgressBarBase.displayName = "ProgressBarBase";

export default ProgressBarBase;
