"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const BadgeSize = {
  SM: "sm",
  MD: "md",
  LG: "lg",
} as const;
export type BadgeSize = (typeof BadgeSize)[keyof typeof BadgeSize];

export const BadgeColor = {
  DefaultGray: "default-gray",
  Primary: "primary",
  Warning: "warning",
  Success: "success",
  Error: "error",
  Info: "info",
} as const;
export type BadgeColor = (typeof BadgeColor)[keyof typeof BadgeColor];

export const BadgeVariant = {
  Outline: "outline",
  Light: "light",
  Filled: "filled",
} as const;
export type BadgeVariant = (typeof BadgeVariant)[keyof typeof BadgeVariant];

// ─── Size config ──────────────────────────────────────────────────────────────
// Literal complete Tailwind class strings per size/slot (not string-interpolated)
// so the JIT scanner can find them — same reasoning as every other Record-keyed
// size table in this library (see Avatar, Chip).

const TEXT_CLASSES: Record<BadgeSize, string> = {
  // Small's 16px line-height is tighter than the `text-caption` token (18px) —
  // same arbitrary-value reasoning as Chip's Small text.
  [BadgeSize.SM]: "text-[12px] leading-4",
  [BadgeSize.MD]: "text-paragraph-s",
  [BadgeSize.LG]: "text-paragraph-s",
};

/**
 * Padding per size × leading/trailing slot, verified directly against Figma
 * for `Default` (no slot), `Icon Left`, and `Icon Right`. Figma's `Flag` and
 * `Avatar` type symbols used a slightly tighter padding than `Icon Left`
 * (`pl-1 pr-2` vs `pl-2 pr-2.5`) for the same 16px leading slot — standardized
 * on `Icon Left`'s numbers here since `icon` is one collapsed prop (see below)
 * and a design-system consumer shouldn't see the leading padding shift based
 * on what they pass into that slot.
 */
const PADDING_CLASSES: Record<
  BadgeSize,
  { base: string; iconLeft: string; iconRight: string; dot: string }
> = {
  [BadgeSize.SM]: {
    base: "px-2.5 py-0.5",
    iconLeft: "pl-2 pr-2.5 py-0.5",
    iconRight: "pl-2.5 pr-2 py-0.5",
    dot: "pl-1 pr-2.5 py-0.5",
  },
  [BadgeSize.MD]: {
    base: "px-2.5 py-0.5",
    iconLeft: "pl-2 pr-2.5 py-0.5",
    iconRight: "pl-2.5 pr-2 py-0.5",
    dot: "pl-1 pr-2.5 py-0.5",
  },
  [BadgeSize.LG]: {
    base: "px-2.5 py-1",
    iconLeft: "pl-2 pr-2.5 py-1",
    iconRight: "pl-2.5 pr-2 py-1",
    dot: "pl-1 pr-2.5 py-1",
  },
};

/**
 * `color` × `variant` → background/border/text. Filled and Light were
 * verified for all six colors; Outline was verified for `DefaultGray` and
 * `Primary` only — `Warning`/`Success`/`Error`/`Info` Outline borders follow
 * the same `-200` palette step by pattern, not individually confirmed (same
 * "anchored + extended, not all verified" honesty as `Avatar`'s indicator
 * sizing). `Info` has no semantic `border-info`/`bg-info-*` gap issue since
 * the raw palette scale (`info-50`…`info-900`) already covers it.
 */
const COLOR_VARIANT_CLASSES: Record<BadgeVariant, Record<BadgeColor, string>> = {
  [BadgeVariant.Filled]: {
    [BadgeColor.DefaultGray]: "border-transparent bg-foreground-01 text-text-quaternary",
    [BadgeColor.Primary]: "border-transparent bg-primary-600 text-primary-foreground",
    [BadgeColor.Warning]: "border-transparent bg-warning-500 text-text-quaternary",
    [BadgeColor.Success]: "border-transparent bg-success-500 text-text-quaternary",
    [BadgeColor.Error]: "border-transparent bg-error-500 text-text-quaternary",
    [BadgeColor.Info]: "border-transparent bg-info-500 text-text-quaternary",
  },
  [BadgeVariant.Light]: {
    [BadgeColor.DefaultGray]: "border-transparent bg-bg-100 text-text-secondary",
    [BadgeColor.Primary]: "border-transparent bg-primary-50 text-primary-900",
    [BadgeColor.Warning]: "border-transparent bg-warning-50 text-warning-900",
    [BadgeColor.Success]: "border-transparent bg-success-100 text-success-900",
    [BadgeColor.Error]: "border-transparent bg-error-50 text-error-900",
    [BadgeColor.Info]: "border-transparent bg-info-50 text-info-900",
  },
  [BadgeVariant.Outline]: {
    [BadgeColor.DefaultGray]: "border-border-200 bg-transparent text-text-secondary",
    [BadgeColor.Primary]: "border-primary-200 bg-transparent text-text-secondary",
    [BadgeColor.Warning]: "border-warning-200 bg-transparent text-text-secondary",
    [BadgeColor.Success]: "border-success-200 bg-transparent text-text-secondary",
    [BadgeColor.Error]: "border-error-200 bg-transparent text-text-secondary",
    [BadgeColor.Info]: "border-info-200 bg-transparent text-text-secondary",
  },
};

/** Solid status-dot color per `color`, matching each color's base `-500` swatch. */
const DOT_COLOR_CLASSES: Record<BadgeColor, string> = {
  [BadgeColor.DefaultGray]: "bg-icon-400",
  [BadgeColor.Primary]: "bg-primary-500",
  [BadgeColor.Warning]: "bg-warning-500",
  [BadgeColor.Success]: "bg-success-500",
  [BadgeColor.Error]: "bg-error-500",
  [BadgeColor.Info]: "bg-info-500",
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BadgeProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, "color"> {
  /** Badge label */
  children: React.ReactNode;
  size?: BadgeSize;
  color?: BadgeColor;
  variant?: BadgeVariant;
  /**
   * Leading/trailing content slot, rendered at 16px. Figma models this as
   * four separate `type` values (`Icon Left`, `Icon Right`, `Flag`, `Brand
   * Icon`/`Avatar`) — `Flag` and `Avatar` are structurally identical to
   * `Icon Left`, just a different placeholder demo asset (a flag image vs an
   * `Avatar`). Collapsed into one `icon` prop, positioned by `iconPosition` —
   * same "consumer-supplied node" convention as `Chip`'s `icon` and
   * `Button`'s `leftIcon`/`rightIcon`. Ignored when `dot` is set.
   */
  icon?: React.ReactNode;
  iconPosition?: "left" | "right";
  /**
   * Renders a small solid status dot instead of `icon` — the Figma `Dot`
   * type. Takes precedence over `icon` if both are passed.
   */
  dot?: boolean;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  (
    {
      children,
      size = BadgeSize.SM,
      color = BadgeColor.DefaultGray,
      variant = BadgeVariant.Filled,
      icon,
      iconPosition = "left",
      dot = false,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const showLeadingIcon = !dot && !!icon && iconPosition === "left";
    const showTrailingIcon = !dot && !!icon && iconPosition === "right";

    const padding = dot
      ? PADDING_CLASSES[size].dot
      : showLeadingIcon
        ? PADDING_CLASSES[size].iconLeft
        : showTrailingIcon
          ? PADDING_CLASSES[size].iconRight
          : PADDING_CLASSES[size].base;

    return (
      <span
        ref={ref}
        {...props}
        id={id}
        className={cn(
          "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full border border-solid font-arimo font-medium",
          padding,
          TEXT_CLASSES[size],
          COLOR_VARIANT_CLASSES[variant][color],
          className,
        )}
      >
        {dot && (
          <span
            className={cn("size-1.5 shrink-0 rounded-full", DOT_COLOR_CLASSES[color])}
          />
        )}
        {showLeadingIcon && (
          <span className="flex size-4 shrink-0 items-center justify-center">
            {icon}
          </span>
        )}
        <span className="truncate">{children}</span>
        {showTrailingIcon && (
          <span className="flex size-4 shrink-0 items-center justify-center">
            {icon}
          </span>
        )}
      </span>
    );
  },
);

Badge.displayName = "Badge";

export default Badge;
