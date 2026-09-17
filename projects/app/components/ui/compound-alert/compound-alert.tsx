"use client";

/**
 * CompoundAlert — compound-API Alert styled to match the flat `Alert` Linear variant.
 *
 * Matches flat Alert's Linear styling exactly:
 *   - Container: `flex flex-col gap-1 rounded-xl p-4 font-arimo`
 *   - Default (no type): `border border-solid border-border-200 bg-bg-0 shadow-button`
 *   - Typed border colors match `ICON_COLOR_BASE` from the flat Alert:
 *     success → `border-success-500`, info → `border-primary-500`,
 *     warning → `border-warning-500`, error → `border-error-500`
 *   - Icon color (for `[&>svg]`): same as border color per variant
 *
 * Use when you need full control over alert content — custom icons, mixed
 * markup, `AlertTitle` + `AlertDescription` compound children — things the
 * flat `Alert` (title/description/actions props) can't support.
 *
 * API:
 *   <CompoundAlert variant="destructive">
 *     <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
 *     <div>
 *       <CompoundAlertTitle>Something went wrong</CompoundAlertTitle>
 *       <CompoundAlertDescription>Please try again.</CompoundAlertDescription>
 *     </div>
 *   </CompoundAlert>
 */

import { cva, type VariantProps } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";

// ─── Variants ─────────────────────────────────────────────────────────────────
// Mirrors the flat Alert's Linear variant border/icon color logic.
// Base: flex flex-col gap-1 rounded-xl p-4 font-arimo (matches flat Alert container)
// `[&>svg]` sets icon color to match the type's accent — same as ICON_COLOR_BASE.

const compoundAlertVariants = cva(
  [
    "flex items-start gap-2 rounded-xl p-4 font-arimo",
    "border border-solid bg-bg-0 shadow-button",
    "[&>svg]:size-6 [&>svg]:shrink-0 [&>svg]:mt-0.5",
  ],
  {
    variants: {
      variant: {
        default:     "border-border-200 [&>svg]:text-text-tertiary",
        destructive: "border-error-500 [&>svg]:text-error-500",
        success:     "border-success-500 [&>svg]:text-success-500",
        warning:     "border-warning-500 [&>svg]:text-warning-500",
        info:        "border-primary-500 [&>svg]:text-primary-500",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CompoundAlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof compoundAlertVariants> {}

export type CompoundAlertTitleProps =
  React.HTMLAttributes<HTMLHeadingElement>;

export type CompoundAlertDescriptionProps =
  React.HTMLAttributes<HTMLDivElement>;

// ─── CompoundAlert ────────────────────────────────────────────────────────────

const CompoundAlert = React.forwardRef<HTMLDivElement, CompoundAlertProps>(
  ({ className, variant, ...props }, ref) => (
    <div
      ref={ref}
      role="alert"
      className={cn(compoundAlertVariants({ variant }), className)}
      {...props}
    />
  ),
);
CompoundAlert.displayName = "CompoundAlert";

// ─── CompoundAlertTitle ───────────────────────────────────────────────────────
// Matches flat Alert's Typography Subtitle Medium: text-text-primary

const CompoundAlertTitle = React.forwardRef<
  HTMLHeadingElement,
  CompoundAlertTitleProps
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn(
      "font-arimo text-subtitle font-medium leading-none text-text-primary",
      className,
    )}
    {...props}
  />
));
CompoundAlertTitle.displayName = "CompoundAlertTitle";

// ─── CompoundAlertDescription ─────────────────────────────────────────────────
// Matches flat Alert's Typography ParagraphM: text-text-secondary

const CompoundAlertDescription = React.forwardRef<
  HTMLParagraphElement,
  CompoundAlertDescriptionProps
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "font-arimo text-paragraph-m text-text-secondary [&_p]:leading-relaxed",
      className,
    )}
    {...props}
  />
));
CompoundAlertDescription.displayName = "CompoundAlertDescription";

export { CompoundAlert, CompoundAlertTitle, CompoundAlertDescription };
