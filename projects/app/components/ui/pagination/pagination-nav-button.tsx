"use client";

import { cva, type VariantProps } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";

const paginationNavButtonVariants = cva(
  [
    "inline-flex items-center justify-center",
    "rounded-lg transition-colors duration-200 ease-out",
    "cursor-pointer font-arimo text-paragraph-s font-medium",
    "focus-visible:outline-none",
    "disabled:cursor-not-allowed disabled:opacity-50",
  ],
  {
    variants: {
      direction: {
        back: "",
        forward: "",
      },
      hasStroke: {
        true: "border border-border-200 bg-bg-0",
        false: "bg-bg-100",
      },
      hasText: {
        true: "gap-1",
        false: "gap-0.5",
      },
    },
    compoundVariants: [
      {
        direction: "back",
        hasStroke: true,
        hasText: true,
        className: "pl-2 pr-4 py-2",
      },
      {
        direction: "back",
        hasStroke: true,
        hasText: false,
        className: "p-2",
      },
      {
        direction: "back",
        hasStroke: false,
        hasText: true,
        className: "pl-4 pr-2 py-2",
      },
      {
        direction: "back",
        hasStroke: false,
        hasText: false,
        className: "p-2",
      },
      {
        direction: "forward",
        hasStroke: true,
        hasText: true,
        className: "pl-4 pr-2 py-2",
      },
      {
        direction: "forward",
        hasStroke: true,
        hasText: false,
        className: "p-2",
      },
      {
        direction: "forward",
        hasStroke: false,
        hasText: true,
        className: "pl-2 pr-4 py-2",
      },
      {
        direction: "forward",
        hasStroke: false,
        hasText: false,
        className: "p-2",
      },
    ],
    defaultVariants: {
      direction: "back",
      hasStroke: false,
      hasText: true,
    },
  },
);

type PaginationNavButtonVariants = VariantProps<
  typeof paginationNavButtonVariants
>;

export interface PaginationNavButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    PaginationNavButtonVariants {
  label?: string;
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 8 14"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M7 0.75L1 7L7 13.25"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const PaginationNavButton = React.forwardRef<
  HTMLButtonElement,
  PaginationNavButtonProps
>(
  (
    {
      className,
      direction = "back",
      hasStroke = false,
      hasText = true,
      label,
      ...props
    },
    ref,
  ) => {
    const iconClass = cn("size-4 shrink-0 text-text-primary", {
      "-scale-x-100": direction === "forward",
    });

    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          paginationNavButtonVariants({ direction, hasStroke, hasText }),
          className,
        )}
        {...props}
      >
        {direction === "back" && !hasStroke && (
          <ChevronIcon className={iconClass} />
        )}
        {direction === "back" && hasStroke && (
          <ChevronIcon className={cn(iconClass, "text-text-secondary")} />
        )}
        {hasText && (
          <span className="shrink-0 text-text-secondary">
            {direction === "back" ? label || "Previous" : label || "Next"}
          </span>
        )}
        {direction === "forward" && (
          <ChevronIcon
            className={cn(iconClass, hasStroke && "text-text-secondary")}
          />
        )}
      </button>
    );
  },
);

PaginationNavButton.displayName = "PaginationNavButton";

export default PaginationNavButton;
