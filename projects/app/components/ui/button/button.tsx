"use client";

import { cva, type VariantProps } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const ButtonVariant = {
  Filled: "filled",
  Light: "light",
  Outlined: "outlined",
  Text: "text",
} as const;
export type ButtonVariant = (typeof ButtonVariant)[keyof typeof ButtonVariant];

export const ButtonColor = {
  DefaultGray: "default-gray",
  Primary: "primary",
  Error: "error",
} as const;
export type ButtonColor = (typeof ButtonColor)[keyof typeof ButtonColor];

export const ButtonSize = {
  XL: "xl",
  LG: "lg",
  MD: "md",
  SM: "sm",
  XS: "xs",
} as const;
export type ButtonSize = (typeof ButtonSize)[keyof typeof ButtonSize];

const buttonVariants = cva(
  [
    "inline-flex items-center justify-center",
    "font-medium font-arimo select-none",
    "transition-colors duration-150 ease-in-out",
    "focus-visible:outline-none",
    "disabled:pointer-events-none",
    "cursor-pointer",
  ],
  {
    variants: {
      // ── Visual style ──────────────────────────────────────────────────────
      variant: {
        [ButtonVariant.Filled]:
          "border border-transparent shadow-button " +
          "disabled:bg-bg-disabled disabled:border-bg-disabled disabled:text-text-disabled",
        [ButtonVariant.Light]:
          "border border-transparent shadow-button " +
          "disabled:bg-bg-disabled disabled:border-bg-disabled disabled:text-text-disabled",
        [ButtonVariant.Outlined]:
          "border bg-transparent shadow-button " +
          "disabled:bg-transparent disabled:border-bg-disabled disabled:text-text-disabled",
        [ButtonVariant.Text]:
          "border border-transparent " +
          "disabled:bg-bg-disabled disabled:border-transparent disabled:text-text-disabled",
      },

      // ── Color intent ──────────────────────────────────────────────────────
      color: {
        [ButtonColor.DefaultGray]: "",
        [ButtonColor.Primary]: "",
        [ButtonColor.Error]: "",
      },

      // ── Size ─────────────────────────────────────────────────────────────
      size: {
        [ButtonSize.XL]: "h-12 px-6 rounded-xl gap-2.5 text-paragraph-m",
        [ButtonSize.LG]: "h-10 px-5 rounded-lg gap-2   text-paragraph-m",
        [ButtonSize.MD]: "h-9  px-4 rounded-lg gap-1.5 text-paragraph-m",
        [ButtonSize.SM]: "h-8  px-3 rounded-md gap-1.5 text-paragraph-s",
        [ButtonSize.XS]: "h-7  px-2 rounded-md gap-1   text-paragraph-s",
      },

      // ── Icon-only (square) ────────────────────────────────────────────────
      iconOnly: {
        true: "",
        false: "",
      },

      // ── Loading ───────────────────────────────────────────────────────────
      loading: {
        true: "cursor-wait",
        false: "",
      },
    },

    // ── Compound variants: color × variant ───────────────────────────────
    compoundVariants: [
      // ── filled + default ──────────────────────────────────────────────
      {
        variant: ButtonVariant.Filled,
        color: ButtonColor.DefaultGray,
        className:
          "bg-foreground-01 text-text-quaternary border-foreground-01 " +
          "hover:bg-foreground-03 hover:border-foreground-03 " +
          "active:bg-foreground-01 active:border-foreground-01",
      },
      // ── filled + primary ─────────────────────────────────────────────
      {
        variant: ButtonVariant.Filled,
        color: ButtonColor.Primary,
        className:
          "bg-primary-500 text-primary-foreground border-primary-500 " +
          "hover:bg-primary-600 hover:border-primary-600 " +
          "active:bg-primary-700 active:border-primary-700",
      },
      // ── filled + error ────────────────────────────────────────────────
      {
        variant: ButtonVariant.Filled,
        color: ButtonColor.Error,
        className:
          "bg-error-500 text-white border-error-500 " +
          "hover:bg-error-600 hover:border-error-600 " +
          "active:bg-error-700 active:border-error-700",
      },

      // ── light + default ──────────────────────────────────────────────
      {
        variant: ButtonVariant.Light,
        color: ButtonColor.DefaultGray,
        className:
          "bg-bg-100 text-text-primary border-bg-100 " +
          "hover:bg-bg-100-hover hover:border-bg-100-hover " +
          "active:bg-bg-0 active:border-border-900",
      },
      // ── light + primary ──────────────────────────────────────────────
      {
        variant: ButtonVariant.Light,
        color: ButtonColor.Primary,
        className:
          "bg-bg-primary-a10 text-primary-500 g-primary-a10 " +
          "hover:bg-bg-primary-a10-hover hover:bg-bg-primary-a10-hover " +
          "active:bg-bg-0 active:border-primary-500",
      },
      // ── light + error ──────────────────────────────────────────────
      {
        variant: ButtonVariant.Light,
        color: ButtonColor.Error,
        className:
          "bg-bg-error-a10 text-error-500 border-bg-error-a10 " +
          "hover:bg-bg-error-a10-hover hover:text-error-600 hover:border-bg-error-a10-hover " +
          "active:bg-bg-0 active:border-border-error",
      },

      // ── outlined + default ────────────────────────────────────────────
      {
        variant: ButtonVariant.Outlined,
        color: ButtonColor.DefaultGray,
        className:
          "border-base-300 text-base-900 " +
          "hover:border-base-400 hover:bg-base-50 " +
          "active:bg-base-100",
      },
      // ── outlined + primary ────────────────────────────────────────────
      {
        variant: ButtonVariant.Outlined,
        color: ButtonColor.Primary,
        className:
          "border-primary-500 text-primary-500 " +
          "hover:border-primary-600 hover:text-primary-600 hover:bg-primary-500/10 " +
          "active:text-primary-600 active:bg-primary-500/15",
      },
      // ── outlined + error ──────────────────────────────────────────────
      {
        variant: ButtonVariant.Outlined,
        color: ButtonColor.Error,
        className:
          "border-error-500 text-error-500 " +
          "hover:border-error-600 hover:text-error-600 hover:bg-error-500/10 " +
          "active:text-error-600 active:bg-error-500/15",
      },

      // ── text + default ───────────────────────────────────────────────
      {
        variant: ButtonVariant.Text,
        color: ButtonColor.DefaultGray,
        className: "text-base-900 hover:bg-base-100 active:bg-base-200",
      },
      // ── text + primary ───────────────────────────────────────────────
      {
        variant: ButtonVariant.Text,
        color: ButtonColor.Primary,
        className:
          "text-primary-500 hover:bg-primary-500/10 active:bg-primary-500/15",
      },
      // ── text + error ─────────────────────────────────────────────────
      {
        variant: ButtonVariant.Text,
        color: ButtonColor.Error,
        className:
          "text-error-500 hover:bg-error-500/10 active:bg-error-500/15",
      },

      // ── icon-only sizing overrides ────────────────────────────────────
      { iconOnly: true, size: ButtonSize.XL, className: "w-12 px-0" },
      { iconOnly: true, size: ButtonSize.LG, className: "w-10 px-0" },
      { iconOnly: true, size: ButtonSize.MD, className: "w-9  px-0" },
      { iconOnly: true, size: ButtonSize.SM, className: "w-8  px-0" },
      { iconOnly: true, size: ButtonSize.XS, className: "w-7  px-0" },
    ],

    defaultVariants: {
      variant: ButtonVariant.Filled,
      color: ButtonColor.Primary,
      size: ButtonSize.MD,
      iconOnly: false,
      loading: false,
    },
  },
);

// ─── Types ────────────────────────────────────────────────────────────────────
type ButtonVariantProps = VariantProps<typeof buttonVariants>;

export interface ButtonProps
  extends
    Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color" | "size">,
    ButtonVariantProps {
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

// ─── Spinner ──────────────────────────────────────────────────────────────────
interface SpinnerProps {
  size: "sm" | "md";
}

const Spinner = ({ size }: SpinnerProps) => (
  <svg
    className={cn("animate-spin", size === "sm" ? "h-3 w-3" : "h-4 w-4")}
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle
      className="opacity-25"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      strokeWidth="4"
    />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
    />
  </svg>
);

// ─── Component ────────────────────────────────────────────────────────────────
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      color,
      size,
      iconOnly,
      loading = false,
      leftIcon,
      rightIcon,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || !!loading;
    const spinnerSize: SpinnerProps["size"] =
      size === "xs" || size === "sm" ? "sm" : "md";

    return (
      <button
        ref={ref}
        disabled={isDisabled}
        aria-busy={!!loading}
        className={cn(
          buttonVariants({ variant, color, size, iconOnly, loading }),
          className,
        )}
        {...props}
      >
        {loading ? (
          <Spinner size={spinnerSize} />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}

        {children}

        {!loading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  },
);

Button.displayName = "Button";

export { buttonVariants };
export default Button;
