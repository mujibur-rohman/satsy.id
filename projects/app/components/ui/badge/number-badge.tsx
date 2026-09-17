"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { BadgeVariant } from "./badge";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const NumberBadgeSize = {
  XS: "xs",
  SM: "sm",
  MD: "md",
  LG: "lg",
} as const;
export type NumberBadgeSize = (typeof NumberBadgeSize)[keyof typeof NumberBadgeSize];

/** No `Info` — Figma's `NumberBadge` color axis only has five values, unlike `Badge`'s six. */
export const NumberBadgeColor = {
  DefaultGray: "default-gray",
  Primary: "primary",
  Warning: "warning",
  Success: "success",
  Error: "error",
} as const;
export type NumberBadgeColor = (typeof NumberBadgeColor)[keyof typeof NumberBadgeColor];

// ─── Size config ──────────────────────────────────────────────────────────────

const TEXT_CLASSES: Record<NumberBadgeSize, string> = {
  [NumberBadgeSize.XS]: "text-[12px] leading-4",
  [NumberBadgeSize.SM]: "text-[12px] leading-4",
  [NumberBadgeSize.MD]: "text-paragraph-s",
  [NumberBadgeSize.LG]: "text-paragraph-s",
};

/** `Width=Fixed` in Figma — a perfect circle sized to fit a single digit. */
const FIXED_DIMENSION_CLASSES: Record<NumberBadgeSize, string> = {
  [NumberBadgeSize.XS]: "size-4",
  [NumberBadgeSize.SM]: "size-5",
  [NumberBadgeSize.MD]: "size-6",
  // Figma's own `Large`/`Fixed` symbol only pins width (`w-[28px]`), leaving
  // height to the text + padding sum (which lands on 28px anyway) — pinned
  // as a full `size-7` here for a guaranteed circle at any content length.
  [NumberBadgeSize.LG]: "size-7",
};

/** `Width=Hug` in Figma — fixed height, auto width, for multi-character content like `"99+"`. */
const HUG_DIMENSION_CLASSES: Record<NumberBadgeSize, string> = {
  [NumberBadgeSize.XS]: "h-4 px-2 py-0.5",
  [NumberBadgeSize.SM]: "h-5 px-2 py-0.5",
  [NumberBadgeSize.MD]: "h-6 px-2.5 py-0.5",
  [NumberBadgeSize.LG]: "h-7 px-2.5 py-1",
};

/**
 * `color` × `variant` → background/border/text. Verified directly for all
 * five colors on `Filled`/`Light`/`Outline`(`Linear`) — `NumberBadge`'s
 * `Light` text color does **not** follow `Badge`'s flat "-900" rule; each
 * color uses its own verified shade (`primary-600`, `warning-700`,
 * `success-600`, `error-600` — not a single consistent step). Figma calls
 * this component's outline style "Linear" (vs. `Badge`'s "Outline") — mapped
 * onto the same `BadgeVariant` enum rather than introducing a duplicate enum
 * for an identical concept. Note `NumberBadge`'s own `Linear`/`Primary`
 * border (`primary-100`) is one palette step lighter than `Badge`'s
 * `Outline`/`Primary` border (`primary-200`) — reproduced as verified, not
 * reconciled between the two components.
 */
const COLOR_VARIANT_CLASSES: Record<BadgeVariant, Record<NumberBadgeColor, string>> = {
  [BadgeVariant.Filled]: {
    [NumberBadgeColor.DefaultGray]: "border-transparent bg-foreground-01 text-text-quaternary",
    [NumberBadgeColor.Primary]: "border-transparent bg-primary-600 text-primary-foreground",
    [NumberBadgeColor.Warning]: "border-transparent bg-warning-500 text-text-quaternary",
    [NumberBadgeColor.Success]: "border-transparent bg-success-500 text-text-quaternary",
    [NumberBadgeColor.Error]: "border-transparent bg-error-500 text-text-quaternary",
  },
  [BadgeVariant.Light]: {
    [NumberBadgeColor.DefaultGray]: "border-transparent bg-bg-100 text-text-secondary",
    [NumberBadgeColor.Primary]: "border-transparent bg-primary-50 text-primary-600",
    [NumberBadgeColor.Warning]: "border-transparent bg-warning-50 text-warning-700",
    [NumberBadgeColor.Success]: "border-transparent bg-success-50 text-success-600",
    [NumberBadgeColor.Error]: "border-transparent bg-error-50 text-error-600",
  },
  [BadgeVariant.Outline]: {
    [NumberBadgeColor.DefaultGray]: "border-border-200 bg-bg-0 text-text-secondary",
    [NumberBadgeColor.Primary]: "border-primary-100 bg-bg-0 text-text-secondary",
    [NumberBadgeColor.Warning]: "border-warning-100 bg-bg-0 text-text-secondary",
    [NumberBadgeColor.Success]: "border-success-100 bg-bg-0 text-text-secondary",
    [NumberBadgeColor.Error]: "border-error-100 bg-bg-0 text-text-secondary",
  },
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface NumberBadgeProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, "color"> {
  /** Badge content — a count (`3`), overflow (`"9+"`), or short label (`"New"`) */
  children: React.ReactNode;
  size?: NumberBadgeSize;
  color?: NumberBadgeColor;
  variant?: BadgeVariant;
  /** `false` is Figma's `Width=Hug` — auto width for multi-character content */
  fixedWidth?: boolean;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const NumberBadge = React.forwardRef<HTMLSpanElement, NumberBadgeProps>(
  (
    {
      children,
      size = NumberBadgeSize.SM,
      color = NumberBadgeColor.DefaultGray,
      variant = BadgeVariant.Outline,
      fixedWidth = true,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    return (
      <span
        ref={ref}
        {...props}
        id={id}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border border-solid font-arimo font-medium",
          fixedWidth ? FIXED_DIMENSION_CLASSES[size] : HUG_DIMENSION_CLASSES[size],
          TEXT_CLASSES[size],
          COLOR_VARIANT_CLASSES[variant][color],
          className,
        )}
      >
        <span className="truncate">{children}</span>
      </span>
    );
  },
);

NumberBadge.displayName = "NumberBadge";

export default NumberBadge;
