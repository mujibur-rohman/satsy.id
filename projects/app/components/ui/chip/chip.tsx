"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const ChipSize = {
  SM: "sm",
  MD: "md",
  LG: "lg",
} as const;
export type ChipSize = (typeof ChipSize)[keyof typeof ChipSize];

// ─── Local icon ───────────────────────────────────────────────────────────────
// Traced from the real downloaded "cancel" vector asset (`get_design_context`'s
// `<img>` tag pointed at an actual SVG, not a raster export — same discovery as
// Avatar's badge/placeholder icons), re-centered onto a round 0–10 viewBox
// instead of Figma's fractional-unit export so it composes cleanly at every
// close-button size below.

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 10 10"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M2.5 2.5L7.5 7.5M7.5 2.5L2.5 7.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Size config ──────────────────────────────────────────────────────────────
// Literal complete Tailwind class strings per size/slot combination (not
// string-interpolated) so the JIT scanner can find them — same reasoning as
// every other Record-keyed size table in this library (see Avatar).

const TEXT_CLASSES: Record<ChipSize, string> = {
  // Figma's "Caption/Medium" style used at Small has a tighter 16px line-height
  // than this library's own `text-caption` token (18px, see Typography) — kept
  // as an arbitrary value rather than the token so the 24px pill height matches
  // the design exactly.
  [ChipSize.SM]: "text-[12px] leading-4",
  [ChipSize.MD]: "text-paragraph-s",
  [ChipSize.LG]: "text-paragraph-s",
};

const ICON_CLASSES: Record<ChipSize, string> = {
  [ChipSize.SM]: "size-4",
  [ChipSize.MD]: "size-5",
  [ChipSize.LG]: "size-5",
};

const CLOSE_GLYPH_CLASSES: Record<ChipSize, string> = {
  [ChipSize.SM]: "size-2.5",
  [ChipSize.MD]: "size-3",
  [ChipSize.LG]: "size-3.5",
};

/**
 * Padding per size × {base, icon-only, close-only}, verified directly against
 * Figma. The icon+close combination (both slots present at once) was not a
 * distinct Figma symbol — it's inferred by combining each slot's own side
 * (icon's left padding + close's right padding), not independently verified.
 */
const PADDING_CLASSES: Record<
  ChipSize,
  { base: string; icon: string; close: string; iconClose: string }
> = {
  [ChipSize.SM]: {
    base: "px-2 py-1",
    icon: "pl-1 pr-2 py-1",
    close: "pl-2 pr-1.5 py-1",
    iconClose: "pl-1 pr-1.5 py-1",
  },
  [ChipSize.MD]: {
    base: "px-2.5 py-1",
    icon: "pl-1 pr-2 py-1",
    close: "pl-2.5 pr-2 py-1",
    iconClose: "pl-1 pr-2 py-1",
  },
  [ChipSize.LG]: {
    base: "px-3 py-1.5",
    icon: "pl-1.5 pr-2.5 py-1.5",
    close: "pl-3 pr-2 py-1.5",
    iconClose: "pl-1.5 pr-2 py-1.5",
  },
};

function paddingClasses(size: ChipSize, hasIcon: boolean, hasClose: boolean) {
  const p = PADDING_CLASSES[size];
  if (hasIcon && hasClose) return p.iconClose;
  if (hasIcon) return p.icon;
  if (hasClose) return p.close;
  return p.base;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ChipProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "onClick"> {
  /** Chip label */
  children: React.ReactNode;
  size?: ChipSize;
  /**
   * Leading content slot — 16/20/20px per size. Figma models this as five
   * separate `type` values (Icon, Avatar, Flag, Brand Icon, Crypto), but all
   * five are structurally identical: a single consumer-supplied visual before
   * the label. Collapsed into one `icon` prop (same "consumer-supplied
   * ReactNode" convention as `Button`'s `leftIcon` and `Dropdown`'s item
   * `icon`) — pass a plain icon, an `<Avatar size={AvatarSize.Size16} />` for
   * the Figma "Avatar" type, a flag image, a brand logo, or a crypto logo.
   * Omit for the Figma "Default" type (no leading content).
   */
  icon?: React.ReactNode;
  /** Presence renders the trailing remove/close button */
  onRemove?: () => void;
  /** Presence makes the whole chip clickable/selectable */
  onClick?: () => void;
  disabled?: boolean;
  /**
   * Real prop, not a CSS pseudo-class — there's no native "being dragged"
   * state (same reasoning as `Accordion`'s `open` or `CheckboxTree`'s
   * `indeterminate`). Applies the elevated `shadow-m` used while reordering a
   * chip in a drag-and-drop list.
   */
  dragging?: boolean;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Chip = React.forwardRef<HTMLDivElement, ChipProps>(
  (
    {
      children,
      size = ChipSize.SM,
      icon,
      onRemove,
      onClick,
      disabled = false,
      dragging = false,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const clickable = !!onClick && !disabled;

    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!clickable) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onClick?.();
      }
    };

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        role={clickable ? "button" : undefined}
        tabIndex={clickable ? 0 : undefined}
        aria-disabled={disabled || undefined}
        onClick={clickable ? onClick : undefined}
        onKeyDown={clickable ? handleKeyDown : undefined}
        className={cn(
          "inline-flex w-fit shrink-0 items-center gap-1 rounded-full border border-solid font-arimo font-medium outline-none transition-colors duration-150",
          paddingClasses(size, !!icon, !!onRemove),
          TEXT_CLASSES[size],
          disabled
            ? "cursor-not-allowed border-border-disabled text-text-disabled"
            : cn(
                "border-border-200 text-text-primary",
                dragging ? "bg-bg-0 shadow-m" : "bg-transparent",
                clickable &&
                  "cursor-pointer hover:bg-bg-0-hover focus-visible:bg-bg-0 focus-visible:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
              ),
          className,
        )}
      >
        {icon && (
          <span
            className={cn(
              "flex shrink-0 items-center justify-center",
              ICON_CLASSES[size],
            )}
          >
            {icon}
          </span>
        )}

        <span className="truncate">{children}</span>

        {onRemove && (
          <button
            type="button"
            aria-label="Remove"
            disabled={disabled}
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full bg-bg-100 p-0.5 outline-none transition-colors duration-150",
              disabled
                ? "cursor-not-allowed text-icon-400"
                : "cursor-pointer text-icon-700 hover:bg-bg-200 focus-visible:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
            )}
          >
            <CloseIcon className={CLOSE_GLYPH_CLASSES[size]} />
          </button>
        )}
      </div>
    );
  },
);

Chip.displayName = "Chip";

export default Chip;
