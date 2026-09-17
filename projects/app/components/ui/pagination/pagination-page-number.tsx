"use client";

import { cva, type VariantProps } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";

const paginationPageNumberVariants = cva(
  [
    "inline-flex items-center justify-center",
    "size-9 shrink-0",
    "text-paragraph-s font-medium",
    "transition-all duration-200 ease-out",
    "cursor-pointer",
    "focus-visible:outline-none",
    "disabled:cursor-not-allowed",
  ],
  {
    variants: {
      state: {
        default: "bg-transparent text-text-tertiary rounded-lg",
        "hover-square": "bg-bg-100 text-text-tertiary rounded-lg",
        "hover-round": "bg-bg-100 text-text-tertiary rounded-full",
        "active-square": "bg-bg-100 text-text-primary rounded-lg",
        "active-round": "bg-bg-100 text-text-primary rounded-full",
        disabled: "bg-transparent text-text-tertiary rounded-lg opacity-50",
      },
    },
    defaultVariants: {
      state: "default",
    },
  },
);

type PaginationPageNumberVariants = VariantProps<
  typeof paginationPageNumberVariants
>;

export interface PaginationPageNumberProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    PaginationPageNumberVariants {
  number: string | number;
}

export const PaginationPageNumber = React.forwardRef<
  HTMLButtonElement,
  PaginationPageNumberProps
>(({ className, state = "default", number, ...props }, ref) => {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(paginationPageNumberVariants({ state }), className)}
      {...props}
    >
      {String(number)}
    </button>
  );
});

PaginationPageNumber.displayName = "PaginationPageNumber";

export default PaginationPageNumber;
