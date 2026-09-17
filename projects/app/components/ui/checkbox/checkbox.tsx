"use client";

import { cva } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";
import { CheckboxCheckIcon, CheckboxIndeterminateIcon } from "../icons";
import { Typography, TypographyVariant, TypographyWeight } from "../typography";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const CheckboxColor = {
  BaseGray: "base-gray",
  Primary: "primary",
} as const;
export type CheckboxColor = (typeof CheckboxColor)[keyof typeof CheckboxColor];

export const CheckboxSize = {
  MD: "md",
  SM: "sm",
} as const;
export type CheckboxSize = (typeof CheckboxSize)[keyof typeof CheckboxSize];

type CheckboxVisual = "unchecked" | "filled";

// ─── Box (border/fill/state) ───────────────────────────────────────────────────
// `visual` tracks checked-or-indeterminate as one state — both render the same
// filled box, only the icon inside (check vs. dash) differs. Hover/focus stay
// real `group-hover:`/`peer-focus-visible:` pseudo-classes (same deviation as
// Input's Hover/Focused); every other state is driven explicitly by props so a
// consumer never has to fight the checkbox's own interaction state.

const checkboxBoxVariants = cva(
  [
    "relative flex shrink-0 items-center justify-center",
    "border border-solid transition-colors duration-150 ease-in-out",
    "peer-focus-visible:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
  ],
  {
    variants: {
      size: {
        [CheckboxSize.MD]: "size-5 rounded-sm [&_svg]:size-5",
        [CheckboxSize.SM]: "size-4 rounded-xs [&_svg]:size-2.5",
      },
      visual: {
        unchecked: "bg-bg-0 border-border-300 group-hover:bg-bg-50",
        filled: "border-transparent text-icon-0",
      },
      color: {
        [CheckboxColor.BaseGray]: "",
        [CheckboxColor.Primary]: "",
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
        color: CheckboxColor.BaseGray,
        error: false,
        disabled: false,
        className: "bg-foreground-01 group-hover:bg-foreground-03",
      },
      {
        visual: "filled",
        color: CheckboxColor.Primary,
        error: false,
        disabled: false,
        className: "bg-primary-500 group-hover:bg-primary-600",
      },

      // ── error — overrides color intent, matches the Figma spec where the
      //    "Color" axis is ignored once "State=Error" is set ─────────────────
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
      size: CheckboxSize.MD,
      visual: "unchecked",
      color: CheckboxColor.BaseGray,
      error: false,
      disabled: false,
    },
  },
);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "color"> {
  /** Fill color when checked/indeterminate — ignored while `error` is true */
  color?: CheckboxColor;
  size?: CheckboxSize;
  /** Error border (unchecked) / error fill (checked or indeterminate) */
  error?: boolean;
  /** Shows the dash icon and filled box regardless of `checked` — set imperatively on the underlying `<input>`, mirroring the native DOM property */
  indeterminate?: boolean;
  label?: React.ReactNode;
  /** Rendered below the label; red when `error` is true */
  helperText?: string;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      className,
      color = CheckboxColor.BaseGray,
      size = CheckboxSize.MD,
      error = false,
      indeterminate = false,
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

    const innerRef = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(ref, () => innerRef.current as HTMLInputElement);

    const isControlled = checked !== undefined;
    const [uncontrolledChecked, setUncontrolledChecked] = React.useState(
      !!defaultChecked,
    );
    const isChecked = isControlled ? !!checked : uncontrolledChecked;

    React.useEffect(() => {
      if (innerRef.current) innerRef.current.indeterminate = indeterminate;
    }, [indeterminate]);

    const visual: CheckboxVisual =
      isChecked || indeterminate ? "filled" : "unchecked";

    return (
      <label
        className={cn(
          "group inline-flex items-start gap-2 font-arimo",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
          className,
        )}
      >
        <input
          ref={innerRef}
          id={inputId}
          type="checkbox"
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
          className={checkboxBoxVariants({
            size,
            visual,
            color,
            error,
            disabled,
          })}
        >
          {indeterminate ? (
            <CheckboxIndeterminateIcon />
          ) : isChecked ? (
            <CheckboxCheckIcon />
          ) : null}
        </span>

        {(label || helperText) && (
          // min-w-0: lets long `label`/`helperText` content wrap instead of overflowing when
          // an ancestor constrains this row's width (e.g. CheckboxCards)
          <span className="flex min-w-0 flex-col items-start pt-px">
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

Checkbox.displayName = "Checkbox";

export { checkboxBoxVariants };
export default Checkbox;
