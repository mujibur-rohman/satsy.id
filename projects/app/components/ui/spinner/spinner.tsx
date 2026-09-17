"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const SpinnerColor = {
  BaseGray: "base-gray",
  Primary: "primary",
} as const;
export type SpinnerColor = (typeof SpinnerColor)[keyof typeof SpinnerColor];

export const SpinnerSize = {
  XS: "xs",
  SM: "sm",
  MD: "md",
  LG: "lg",
  XL: "xl",
} as const;
export type SpinnerSize = (typeof SpinnerSize)[keyof typeof SpinnerSize];

// ─── Config ───────────────────────────────────────────────────────────────────
// Pixel sizes verified against the Figma "Loading" ring container per size —
// the ring itself carries the size, not a fixed glyph scaled up (unlike most
// icon-shaped components in this library).
const SIZE_PX: Record<SpinnerSize, number> = {
  [SpinnerSize.XS]: 48,
  [SpinnerSize.SM]: 64,
  [SpinnerSize.MD]: 80,
  [SpinnerSize.LG]: 96,
  [SpinnerSize.XL]: 128,
};

// Figma's own type-scale pairing per size ("Paragraph S" at XS up through "H6"
// at XL) — reused instead of inventing a new label scale.
const LABEL_TEXT_CLASSES: Record<SpinnerSize, string> = {
  [SpinnerSize.XS]: "text-paragraph-s",
  [SpinnerSize.SM]: "text-paragraph-m",
  [SpinnerSize.MD]: "text-paragraph-l",
  [SpinnerSize.LG]: "text-subtitle",
  [SpinnerSize.XL]: "text-h6",
};

// Verified by downloading the real per-(size,color) SVG export and reading
// its baked stroke hex (both size-48 exports diffed to confirm the track and
// arc colors don't shift across sizes): track is always `icon-100`
// (`#F2F4F7`); the arc is `icon-800` (`#1A232D`) for `BaseGray`, `primary-500`
// (`#C73A34`) for `Primary` — not `icon-900`/`text-primary`, despite both
// resolving to the same `#141C25` elsewhere in the system.
const ARC_COLOR_CLASSES: Record<SpinnerColor, string> = {
  [SpinnerColor.BaseGray]: "text-icon-800",
  [SpinnerColor.Primary]: "text-primary-500",
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SpinnerProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "color"> {
  color?: SpinnerColor;
  size?: SpinnerSize;
  /** Caption below the ring, e.g. "Loading...". Omit for a bare ring. */
  label?: React.ReactNode;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────
// Real, functioning components over static Figma frames: Figma renders every
// (color, size) cell as its own baked, non-animated SVG export (10 static
// assets). This is instead one traced ring (a circle stroked as a 270° arc,
// same "round track + rotating arc" shape as the exported paths) driven by a
// real `animate-spin` CSS animation — same "real interactivity over a static
// Figma asset" call as `Dropdown`'s open state and `Accordion`'s interactive
// header.

export const Spinner = React.forwardRef<HTMLDivElement, SpinnerProps>(
  (
    {
      color = SpinnerColor.BaseGray,
      size = SpinnerSize.XS,
      label,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const px = SIZE_PX[size];

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        role="status"
        aria-label={typeof label === "string" ? undefined : "Loading"}
        className={cn("inline-flex flex-col items-center gap-3", className)}
      >
        <svg
          className={cn("animate-spin shrink-0", ARC_COLOR_CLASSES[color])}
          style={{ width: px, height: px }}
          viewBox="0 0 54 54"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <circle
            cx="27"
            cy="27"
            r="24"
            className="text-icon-100"
            stroke="currentColor"
            strokeWidth="6"
          />
          <circle
            cx="27"
            cy="27"
            r="24"
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray="113 151"
          />
        </svg>
        {label && (
          <p
            className={cn(
              "font-arimo font-medium text-text-secondary",
              LABEL_TEXT_CLASSES[size],
            )}
          >
            {label}
          </p>
        )}
      </div>
    );
  },
);

Spinner.displayName = "Spinner";

export default Spinner;
