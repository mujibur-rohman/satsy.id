"use client";

import { cva } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";
import { InfoCircleIcon } from "../icons";
import { Typography, TypographyVariant, TypographyWeight } from "../typography";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const InputVariant = {
  Classic: "classic",
  Line: "line",
} as const;
export type InputVariant = (typeof InputVariant)[keyof typeof InputVariant];

// ─── Field box (border/background/state) ───────────────────────────────────────
// Addon slots (`leadingAddon` / `trailingAddon`) only apply to the Classic
// variant — the Figma "Line" type renders its addon content inline within the
// same underlined row, so use `leftIcon` / `rightIcon` for Line prefixes.

const inputFieldVariants = cva(
  [
    "flex items-center gap-2 w-full",
    "font-arimo",
    "transition-colors duration-150 ease-in-out",
  ],
  {
    variants: {
      variant: {
        [InputVariant.Classic]:
          "bg-bg-0 border border-solid shadow-button px-3 py-2",
        [InputVariant.Line]: "bg-transparent border-b border-solid px-1 py-2",
      },
      error: {
        true: "",
        false: "",
      },
      hasLeadingAddon: {
        true: "",
        false: "",
      },
      hasTrailingAddon: {
        true: "",
        false: "",
      },
      disabled: {
        true: "",
        false: "",
      },
    },
    compoundVariants: [
      // ── Classic — border/state colors ──────────────────────────────────────
      {
        variant: InputVariant.Classic,
        error: false,
        className:
          "border-border-200 hover:border-border-200-hover " +
          "focus-within:z-10 focus-within:border-foreground-01 " +
          "focus-within:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
      },
      {
        variant: InputVariant.Classic,
        error: true,
        className: "border-error-500",
      },

      // ── Line — border/state colors ─────────────────────────────────────────
      {
        variant: InputVariant.Line,
        error: false,
        className:
          "border-border-200 hover:border-border-200-hover focus-within:border-foreground-01",
      },
      {
        variant: InputVariant.Line,
        error: true,
        className: "border-error-500",
      },

      // ── Classic — corner rounding depending on attached addons ─────────────
      {
        variant: InputVariant.Classic,
        hasLeadingAddon: false,
        hasTrailingAddon: false,
        className: "rounded-md",
      },
      {
        variant: InputVariant.Classic,
        hasLeadingAddon: true,
        hasTrailingAddon: false,
        className: "rounded-r-md",
      },
      {
        variant: InputVariant.Classic,
        hasLeadingAddon: false,
        hasTrailingAddon: true,
        className: "rounded-l-md",
      },
      {
        variant: InputVariant.Classic,
        hasLeadingAddon: true,
        hasTrailingAddon: true,
        className: "rounded-none",
      },
      { hasLeadingAddon: true, className: "border-l-0" },
      { hasTrailingAddon: true, className: "border-r-0" },

      // ── Disabled — always wins (declared last) ──────────────────────────────
      {
        disabled: true,
        className: "bg-bg-disabled border-bg-disabled pointer-events-none",
      },
    ],
    defaultVariants: {
      variant: InputVariant.Classic,
      error: false,
      hasLeadingAddon: false,
      hasTrailingAddon: false,
      disabled: false,
    },
  },
);

const addonVariants = cva(
  "flex shrink-0 items-center bg-bg-50 border border-border-200 border-solid px-3 py-2 font-arimo text-paragraph-m text-text-tertiary",
  {
    variants: {
      side: {
        leading: "rounded-l-md border-r-0",
        trailing: "rounded-r-md border-l-0",
      },
    },
  },
);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface InputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "size"
> {
  /** Visual style — bordered box (`classic`, default) or underlined row (`line`) */
  variant?: InputVariant;
  /** Shows the error border/text and, when `helperText` is set, the error hint icon */
  error?: boolean;
  label?: string;
  /** Renders a required-field asterisk next to the label */
  required?: boolean;
  /** e.g. "(optional)" — rendered next to the label */
  optionalText?: string;
  /** Icon/tooltip trigger rendered at the end of the label row */
  labelIcon?: React.ReactNode;
  /** Rendered below the field; red when `error` is true */
  helperText?: string;
  /** Plain icon rendered inside the field, before the value */
  leftIcon?: React.ReactNode;
  /** Plain icon rendered inside the field, after the value */
  rightIcon?: React.ReactNode;
  /** Attached box before the field (`variant="classic"` only), e.g. `https://` */
  leadingAddon?: React.ReactNode;
  /** Attached box after the field (`variant="classic"` only), e.g. a `⌘S` chip */
  trailingAddon?: React.ReactNode;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      variant = InputVariant.Classic,
      error = false,
      label,
      required = false,
      optionalText,
      labelIcon,
      helperText,
      leftIcon,
      rightIcon,
      leadingAddon,
      trailingAddon,
      disabled = false,
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const hasLeadingAddon = variant === InputVariant.Classic && !!leadingAddon;
    const hasTrailingAddon =
      variant === InputVariant.Classic && !!trailingAddon;

    return (
      <div className={cn("flex w-full flex-col gap-2", className)}>
        {label && (
          <div className="flex items-center gap-1">
            <Typography
              as="label"
              htmlFor={inputId}
              variant={TypographyVariant.ParagraphS}
              weight={TypographyWeight.Medium}
              className="text-text-primary"
            >
              {label}
            </Typography>
            {required && (
              <Typography
                as="span"
                variant={TypographyVariant.ParagraphS}
                weight={TypographyWeight.Medium}
                className="text-primary-500"
              >
                *
              </Typography>
            )}
            {optionalText && (
              <Typography
                as="span"
                variant={TypographyVariant.ParagraphS}
                className="text-text-tertiary"
              >
                {optionalText}
              </Typography>
            )}
            {labelIcon && (
              <span className="shrink-0 text-icon-500">{labelIcon}</span>
            )}
          </div>
        )}

        <div className="flex w-full items-stretch">
          {hasLeadingAddon && (
            <div className={addonVariants({ side: "leading" })}>
              {leadingAddon}
            </div>
          )}

          <div
            className={inputFieldVariants({
              variant,
              error,
              disabled,
              hasLeadingAddon,
              hasTrailingAddon,
            })}
          >
            {leftIcon && (
              <span className="shrink-0 text-icon-500">{leftIcon}</span>
            )}
            <input
              ref={ref}
              id={inputId}
              disabled={disabled}
              aria-invalid={error || undefined}
              className={cn(
                "w-full min-w-0 flex-1 bg-transparent font-arimo text-paragraph-m text-text-primary outline-none",
                "placeholder:text-text-tertiary",
                "disabled:cursor-not-allowed disabled:text-text-disabled",
              )}
              {...props}
            />
            {rightIcon && (
              <span className="shrink-0 text-icon-500">{rightIcon}</span>
            )}
          </div>

          {hasTrailingAddon && (
            <div className={addonVariants({ side: "trailing" })}>
              {trailingAddon}
            </div>
          )}
        </div>

        {helperText && (
          <div className="flex items-center gap-1">
            {error && <InfoCircleIcon className="text-error-500" />}
            <Typography
              as="p"
              variant={TypographyVariant.ParagraphS}
              className={error ? "text-error-500" : "text-text-tertiary"}
            >
              {helperText}
            </Typography>
          </div>
        )}
      </div>
    );
  },
);

Input.displayName = "Input";

export { inputFieldVariants };
export default Input;
