"use client";

import { cva } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";
import { Typography, TypographyVariant, TypographyWeight } from "../typography";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const RadioColor = {
  BaseGray: "base-gray",
  Primary: "primary",
} as const;
export type RadioColor = (typeof RadioColor)[keyof typeof RadioColor];

export const RadioSize = {
  MD: "md",
  SM: "sm",
} as const;
export type RadioSize = (typeof RadioSize)[keyof typeof RadioSize];

type RadioVisual = "unchecked" | "filled";

// ─── Outer circle (border/fill/state) ─────────────────────────────────────────
// The outer circle mirrors the Checkbox box variant — same state axis
// (unchecked/filled, color, error, disabled) — with `rounded-full` substituted
// for the checkbox's `rounded-sm`/`rounded-xs`. `text-icon-0` on the `filled`
// base sets the `currentColor` that `radioDotVariants` inherits via `bg-current`.

const radioButtonVariants = cva(
  [
    "flex shrink-0 items-center justify-center",
    "rounded-full border border-solid transition-colors duration-150 ease-in-out",
    "peer-focus-visible:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
  ],
  {
    variants: {
      size: {
        [RadioSize.MD]: "size-5",
        [RadioSize.SM]: "size-4",
      },
      visual: {
        unchecked: "bg-bg-0 border-border-300 group-hover:bg-bg-50",
        filled: "border-transparent text-icon-0",
      },
      color: {
        [RadioColor.BaseGray]: "",
        [RadioColor.Primary]: "",
      },
      error: {
        true: "",
        false: "",
      },
      disabled: {
        true: "",
        false: "",
      },
    },
    compoundVariants: [
      // ── filled — color intent (only when not error/disabled) ──────────────
      {
        visual: "filled",
        color: RadioColor.BaseGray,
        error: false,
        disabled: false,
        className: "bg-foreground-01 group-hover:bg-foreground-03",
      },
      {
        visual: "filled",
        color: RadioColor.Primary,
        error: false,
        disabled: false,
        className: "bg-primary-500 group-hover:bg-primary-600",
      },

      // ── error — overrides color intent ────────────────────────────────────
      {
        visual: "unchecked",
        error: true,
        disabled: false,
        className: "border-error-500 bg-bg-0 group-hover:bg-bg-0",
      },
      {
        visual: "filled",
        error: true,
        disabled: false,
        className: "bg-error-500 group-hover:bg-error-600",
      },

      // ── disabled — always wins (declared last) ─────────────────────────────
      {
        visual: "unchecked",
        disabled: true,
        className: "bg-bg-0 border-border-disabled group-hover:bg-bg-0",
      },
      {
        visual: "filled",
        disabled: true,
        className: "bg-bg-disabled text-icon-300 group-hover:bg-bg-disabled",
      },
    ],
    defaultVariants: {
      size: RadioSize.MD,
      visual: "unchecked",
      color: RadioColor.BaseGray,
      error: false,
      disabled: false,
    },
  },
);

// ─── Inner dot ────────────────────────────────────────────────────────────────
// Uses `bg-current` so it inherits the `text-icon-0` / `text-icon-300` set by
// the outer circle's filled variant — white dot when selected, gray when disabled.

const radioDotVariants = cva("absolute rounded-full bg-current shrink-0", {
  variants: {
    size: {
      [RadioSize.MD]: "size-2.5",
      [RadioSize.SM]: "size-2",
    },
  },
  defaultVariants: {
    size: RadioSize.MD,
  },
});

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RadioProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "color"> {
  /** Fill color when selected — ignored while `error` is true */
  color?: RadioColor;
  size?: RadioSize;
  /** Error border (unselected) / error fill (selected) */
  error?: boolean;
  label?: React.ReactNode;
  /** Rendered below the label; red when `error` is true */
  helperText?: string;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Radio = React.forwardRef<HTMLInputElement, RadioProps>(
  (
    {
      className,
      color = RadioColor.BaseGray,
      size = RadioSize.MD,
      error = false,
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

    const visual: RadioVisual = isChecked ? "filled" : "unchecked";

    return (
      <label
        className={cn(
          "group inline-flex items-start gap-2 font-arimo",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
          className,
        )}
      >
        <input
          ref={ref}
          id={inputId}
          type="radio"
          className="peer sr-only"
          disabled={disabled}
          checked={isChecked}
          aria-invalid={error || undefined}
          onChange={(event) => {
            if (!isControlled) setUncontrolledChecked(event.target.checked);
            onChange?.(event);
          }}
          {...props}
        />

        <span
          className={radioButtonVariants({
            size,
            visual,
            color,
            error,
            disabled,
          })}
        >
          {isChecked && <span className={radioDotVariants({ size })} />}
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
                className={disabled ? "text-text-disabled" : "text-text-primary"}
              >
                {label}
              </Typography>
            )}
            {helperText && (
              <Typography
                as="span"
                variant={TypographyVariant.ParagraphS}
                className={error ? "text-error-500" : "text-text-tertiary"}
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

Radio.displayName = "Radio";

export { radioButtonVariants, radioDotVariants };
export default Radio;
