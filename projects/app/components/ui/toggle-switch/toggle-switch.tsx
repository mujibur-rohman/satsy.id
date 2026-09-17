"use client";

import { cva } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";
import { Typography, TypographyVariant, TypographyWeight } from "../typography";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const ToggleSwitchColor = {
  BaseGray: "base-gray",
  Primary: "primary",
  RedGreen: "red-green",
} as const;
export type ToggleSwitchColor = (typeof ToggleSwitchColor)[keyof typeof ToggleSwitchColor];

export const ToggleSwitchSize = {
  MD: "md",
  SM: "sm",
} as const;
export type ToggleSwitchSize = (typeof ToggleSwitchSize)[keyof typeof ToggleSwitchSize];

// ─── Track (pill container) ───────────────────────────────────────────────────
// `checked` drives the fill color; `color` selects the palette for both states.
// `RedGreen` is special: off = error-500 (red), on = success-500 (green).
// `peer-focus-visible` mirrors the Checkbox/Radio focus ring pattern.
//
// The `checked` base is intentionally empty so RedGreen's off-state red is not
// overridden by a blanket `bg-bg-200`; off colors are assigned per-color below.

const toggleTrackVariants = cva(
  [
    "relative shrink-0 rounded-full",
    "transition-colors duration-150 ease-in-out",
    "peer-focus-visible:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
  ],
  {
    variants: {
      size: {
        [ToggleSwitchSize.MD]: "h-6 w-11",
        [ToggleSwitchSize.SM]: "h-5 w-9",
      },
      checked: {
        true: "",
        false: "",
      },
      color: {
        [ToggleSwitchColor.BaseGray]: "",
        [ToggleSwitchColor.Primary]: "",
        [ToggleSwitchColor.RedGreen]: "",
      },
      disabled: {
        true: "",
        false: "",
      },
    },
    compoundVariants: [
      // ── OFF colors (not disabled) ──────────────────────────────────────────
      {
        checked: false,
        color: ToggleSwitchColor.BaseGray,
        disabled: false,
        className: "bg-bg-200 group-hover:bg-bg-200",
      },
      {
        checked: false,
        color: ToggleSwitchColor.Primary,
        disabled: false,
        className: "bg-bg-200 group-hover:bg-bg-200",
      },
      {
        checked: false,
        color: ToggleSwitchColor.RedGreen,
        disabled: false,
        className: "bg-error-500 group-hover:bg-error-600",
      },

      // ── ON colors (not disabled) ───────────────────────────────────────────
      {
        checked: true,
        color: ToggleSwitchColor.BaseGray,
        disabled: false,
        className: "bg-foreground-01 group-hover:bg-foreground-03",
      },
      {
        checked: true,
        color: ToggleSwitchColor.Primary,
        disabled: false,
        className: "bg-primary-500 group-hover:bg-primary-600",
      },
      {
        checked: true,
        color: ToggleSwitchColor.RedGreen,
        disabled: false,
        className: "bg-success-500 group-hover:bg-success-600",
      },

      // ── disabled — always wins (declared last) ─────────────────────────────
      {
        disabled: true,
        checked: false,
        className: "bg-bg-200 group-hover:bg-bg-200",
      },
      {
        disabled: true,
        checked: true,
        className: "bg-bg-disabled group-hover:bg-bg-disabled",
      },
    ],
    defaultVariants: {
      size: ToggleSwitchSize.MD,
      checked: false,
      color: ToggleSwitchColor.BaseGray,
      disabled: false,
    },
  },
);

// ─── Thumb (sliding circle) ───────────────────────────────────────────────────
// `before` is the ripple/halo — a soft oversized ring centered on the thumb that
// fades in on hover/focus and grows slightly on press, matching the Figma spec.
// It's positioned via inset + rounded-full at 1.5x the thumb's own footprint,
// centered using negative insets so it sits concentric with the thumb regardless
// of thumb size or translate position (it lives *inside* the thumb span, so it
// inherits the thumb's translate-x automatically).

const toggleThumbVariants = cva(
  [
    "absolute top-0.5 left-0.5 rounded-full bg-bg-0",
    "shadow-[0_1px_2px_rgba(16,24,40,0.06),0_1px_3px_rgba(16,24,40,0.1)]",
    "transition-transform duration-150 ease-in-out",
    // ripple halo
    "before:pointer-events-none before:absolute before:rounded-full before:content-['']",
    "before:opacity-0 before:scale-90 before:transition-[opacity,transform] before:duration-200 before:ease-out",
  ],
  {
    variants: {
      size: {
        [ToggleSwitchSize.MD]: "h-5 w-5 before:-inset-2",
        [ToggleSwitchSize.SM]: "h-4 w-4 before:-inset-1.5",
      },
      checked: {
        true: "",
        false: "",
      },
      color: {
        [ToggleSwitchColor.BaseGray]: "",
        [ToggleSwitchColor.Primary]: "",
        [ToggleSwitchColor.RedGreen]: "",
      },
      disabled: {
        true: "",
        false: [
          "group-hover:before:opacity-100 group-hover:before:scale-100",
          "peer-focus-visible:before:opacity-100 peer-focus-visible:before:scale-100",
          "group-active:before:opacity-100 group-active:before:scale-110",
        ],
      },
    },
    compoundVariants: [
      {
        size: ToggleSwitchSize.MD,
        checked: true,
        className: "translate-x-5",
      },
      {
        size: ToggleSwitchSize.SM,
        checked: true,
        className: "translate-x-4",
      },

      // ── ripple tint by color + state ────────────────────────────────────────
      {
        checked: false,
        color: ToggleSwitchColor.BaseGray,
        className: "before:bg-foreground-01/20",
      },
      {
        checked: false,
        color: ToggleSwitchColor.Primary,
        className: "before:bg-foreground-01/20",
      },
      {
        checked: false,
        color: ToggleSwitchColor.RedGreen,
        className: "before:bg-error-500/20",
      },
      {
        checked: true,
        color: ToggleSwitchColor.BaseGray,
        className: "before:bg-foreground-01/15",
      },
      {
        checked: true,
        color: ToggleSwitchColor.Primary,
        className: "before:bg-primary-500/20",
      },
      {
        checked: true,
        color: ToggleSwitchColor.RedGreen,
        className: "before:bg-success-500/20",
      },
    ],
    defaultVariants: {
      size: ToggleSwitchSize.MD,
      checked: false,
      color: ToggleSwitchColor.BaseGray,
      disabled: false,
    },
  },
);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ToggleSwitchProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "color"> {
  /** Track fill color — `RedGreen` switches off=red/on=green; others use gray off track */
  color?: ToggleSwitchColor;
  size?: ToggleSwitchSize;
  label?: React.ReactNode;
  /** Rendered below the label */
  helperText?: string;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const ToggleSwitch = React.forwardRef<
  HTMLInputElement,
  ToggleSwitchProps
>(
  (
    {
      className,
      color = ToggleSwitchColor.BaseGray,
      size = ToggleSwitchSize.MD,
      label,
      helperText,
      disabled = false,
      checked,
      defaultChecked,
      onChange,
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    const isControlled = checked !== undefined;
    const [uncontrolledChecked, setUncontrolledChecked] = React.useState(
      !!defaultChecked,
    );
    const isChecked = isControlled ? !!checked : uncontrolledChecked;

    return (
      <label
        className={cn(
          "group inline-flex items-start gap-2 font-arimo",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
          className,
        )}
      >
        <input
          ref={ref}
          id={inputId}
          type="checkbox"
          role="switch"
          aria-checked={isChecked}
          className="peer sr-only"
          disabled={disabled}
          checked={isChecked}
          onChange={(event) => {
            if (!isControlled) setUncontrolledChecked(event.target.checked);
            onChange?.(event);
          }}
          {...props}
        />

        <span
          className={toggleTrackVariants({
            size,
            checked: isChecked,
            color,
            disabled,
          })}
        >
          <span
            className={toggleThumbVariants({
              size,
              checked: isChecked,
              color,
              disabled,
            })}
          />
        </span>

        {(label || helperText) && (
          // min-w-0: lets long `label`/`helperText` content wrap instead of overflowing when
          // an ancestor constrains this row's width (e.g. CheckboxCards)
          <span className="flex min-w-0 flex-col items-start">
            {label && (
              <Typography
                as="span"
                variant={TypographyVariant.ParagraphS}
                weight={TypographyWeight.Medium}
                className="text-text-primary"
              >
                {label}
              </Typography>
            )}
            {helperText && (
              <Typography
                as="span"
                variant={TypographyVariant.ParagraphS}
                className="text-text-tertiary"
              >
                {helperText}
              </Typography>
            )}
          </span>
        )}
      </label>
    );
  },
);

ToggleSwitch.displayName = "ToggleSwitch";

export { toggleTrackVariants, toggleThumbVariants };
export default ToggleSwitch;