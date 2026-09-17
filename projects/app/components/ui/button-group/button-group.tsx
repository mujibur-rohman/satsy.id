"use client";

import { cva, type VariantProps } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const ButtonGroupSize = {
  LG: "lg",
  MD: "md",
  SM: "sm",
} as const;
export type ButtonGroupSize = (typeof ButtonGroupSize)[keyof typeof ButtonGroupSize];

// ─── Context ──────────────────────────────────────────────────────────────────
// Shares the group's size with each ButtonGroupButton so it doesn't need to be
// repeated on every item.

const ButtonGroupSizeContext = React.createContext<ButtonGroupSize>(
  ButtonGroupSize.MD,
);

// ─── ButtonGroup (container) ─────────────────────────────────────────────────

export interface ButtonGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: ButtonGroupSize;
}

export const ButtonGroup = React.forwardRef<HTMLDivElement, ButtonGroupProps>(
  ({ className, size = ButtonGroupSize.MD, children, ...props }, ref) => (
    <div
      ref={ref}
      role="group"
      className={cn(
        "inline-flex items-stretch overflow-hidden rounded-sm border border-border-200 bg-bg-0 shadow-button",
        className,
      )}
      {...props}
    >
      <ButtonGroupSizeContext.Provider value={size}>
        {children}
      </ButtonGroupSizeContext.Provider>
    </div>
  ),
);

ButtonGroup.displayName = "ButtonGroup";

// ─── ButtonGroupButton (segment) ─────────────────────────────────────────────

const buttonGroupButtonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2",
    "font-medium font-arimo select-none whitespace-nowrap",
    "border-r border-border-200 last:border-r-0",
    "text-text-primary",
    "transition-colors duration-150 ease-in-out",
    "focus-visible:outline-none",
    "disabled:pointer-events-none disabled:text-text-tertiary",
    "cursor-pointer",
  ],
  {
    variants: {
      // ── Size ─────────────────────────────────────────────────────────────
      size: {
        [ButtonGroupSize.LG]: "h-10 text-paragraph-s",
        [ButtonGroupSize.MD]: "h-8 text-paragraph-s",
        [ButtonGroupSize.SM]: "h-6 text-caption",
      },

      // ── Selected (toggle/pressed) state ───────────────────────────────────
      selected: {
        true: "bg-bg-100",
        false: "bg-bg-0 hover:bg-bg-0-hover",
      },

      // ── Icon presence (drives padding, see compound variants) ────────────
      hasLeftIcon: { true: "", false: "" },
      hasRightIcon: { true: "", false: "" },
      iconOnly: { true: "", false: "" },
    },

    compoundVariants: [
      // ── No icon (text only) ───────────────────────────────────────────
      { hasLeftIcon: false, hasRightIcon: false, iconOnly: false, size: ButtonGroupSize.LG, className: "px-4" },
      { hasLeftIcon: false, hasRightIcon: false, iconOnly: false, size: ButtonGroupSize.MD, className: "px-3" },
      { hasLeftIcon: false, hasRightIcon: false, iconOnly: false, size: ButtonGroupSize.SM, className: "px-2.5" },

      // ── Left icon only ─────────────────────────────────────────────────
      { hasLeftIcon: true, hasRightIcon: false, iconOnly: false, size: ButtonGroupSize.LG, className: "pl-3 pr-5" },
      { hasLeftIcon: true, hasRightIcon: false, iconOnly: false, size: ButtonGroupSize.MD, className: "pl-2.5 pr-4" },
      { hasLeftIcon: true, hasRightIcon: false, iconOnly: false, size: ButtonGroupSize.SM, className: "pl-1.5 pr-3" },

      // ── Right icon only ─────────────────────────────────────────────────
      { hasLeftIcon: false, hasRightIcon: true, iconOnly: false, size: ButtonGroupSize.LG, className: "pl-5 pr-3" },
      { hasLeftIcon: false, hasRightIcon: true, iconOnly: false, size: ButtonGroupSize.MD, className: "pl-4 pr-2.5" },
      { hasLeftIcon: false, hasRightIcon: true, iconOnly: false, size: ButtonGroupSize.SM, className: "pl-3 pr-1.5" },

      // ── Icon both sides ──────────────────────────────────────────────────
      { hasLeftIcon: true, hasRightIcon: true, iconOnly: false, size: ButtonGroupSize.LG, className: "px-3" },
      { hasLeftIcon: true, hasRightIcon: true, iconOnly: false, size: ButtonGroupSize.MD, className: "px-2.5" },
      { hasLeftIcon: true, hasRightIcon: true, iconOnly: false, size: ButtonGroupSize.SM, className: "px-1.5" },

      // ── Icon only ─────────────────────────────────────────────────────────
      { iconOnly: true, size: ButtonGroupSize.LG, className: "px-3" },
      { iconOnly: true, size: ButtonGroupSize.MD, className: "px-2.5" },
      { iconOnly: true, size: ButtonGroupSize.SM, className: "px-1.5" },
    ],

    defaultVariants: {
      size: ButtonGroupSize.MD,
      selected: false,
      hasLeftIcon: false,
      hasRightIcon: false,
      iconOnly: false,
    },
  },
);

type ButtonGroupButtonVariantProps = VariantProps<typeof buttonGroupButtonVariants>;

export interface ButtonGroupButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color" | "size">,
    Pick<ButtonGroupButtonVariantProps, "size"> {
  /** Marks this segment as the active/pressed one in the group */
  selected?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  /** Square, icon-only segment — pass the icon directly as `children` */
  iconOnly?: boolean;
}

export const ButtonGroupButton = React.forwardRef<
  HTMLButtonElement,
  ButtonGroupButtonProps
>(
  (
    {
      className,
      size,
      selected = false,
      leftIcon,
      rightIcon,
      iconOnly = false,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const groupSize = React.useContext(ButtonGroupSizeContext);
    const resolvedSize = size ?? groupSize;

    return (
      <button
        ref={ref}
        disabled={disabled}
        aria-pressed={selected}
        className={cn(
          buttonGroupButtonVariants({
            size: resolvedSize,
            selected,
            hasLeftIcon: !!leftIcon,
            hasRightIcon: !!rightIcon,
            iconOnly,
          }),
          className,
        )}
        {...props}
      >
        {leftIcon && <span className="shrink-0">{leftIcon}</span>}
        {children}
        {rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  },
);

ButtonGroupButton.displayName = "ButtonGroupButton";

export { buttonGroupButtonVariants };
