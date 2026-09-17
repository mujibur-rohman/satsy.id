"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Local icons ──────────────────────────────────────────────────────────────

/**
 * Connector chevron between steps. Verified by downloading the connector's
 * asset (node `103:3627`): the exact same left-pointing chevron path used by
 * `Pagination`'s nav buttons (`#141C25`), mirrored via `-scale-x-100` — same
 * "single glyph, transform for direction" convention, kept as its own local
 * copy rather than shared, matching how `Dropdown`/`Accordion`/`CheckboxTree`
 * each keep their own local chevron instead of a shared one.
 */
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

/**
 * The completed-step check. Figma's own asset (downloaded and inspected,
 * nodes `821:2789`'s two `Vector` children) is a right-angle line
 * (`M x0,y0 V y1 H x1`) stretched non-uniformly inside a rotated, CSS
 * `container-query`-sized wrapper to fake a checkmark — a rendering trick
 * that only makes sense inside Figma's own layout engine. Reproduced here as
 * a standard three-point checkmark path instead of porting that trick
 * verbatim; visually identical result, without depending on `container-type`
 * CSS support.
 */
function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M3.5 8.5L6.5 11.5L12.5 5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface StepperItem {
  label: React.ReactNode;
  /** Only rendered when `showDescription` is set on the `Stepper`. */
  description?: React.ReactNode;
}

export interface StepperProps extends React.OlHTMLAttributes<HTMLOListElement> {
  /** Not fixed to Figma's 2–6 step demo — any length works, same "real component, not a port of the static preview" reasoning as `CheckboxTree`. */
  steps: StepperItem[];
  /** 0-indexed. Steps before it render as completed, this one as current, everything after as upcoming. */
  currentStep: number;
  /** Figma's `description` axis — toggles every step between a bare label and a label + description pair. */
  showDescription?: boolean;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Stepper = React.forwardRef<HTMLOListElement, StepperProps>(
  ({ steps, currentStep, showDescription = false, className, id, ...props }, ref) => {
    return (
      <ol
        ref={ref}
        {...props}
        id={id}
        className={cn("flex items-center gap-2.5", className)}
      >
        {steps.map((step, index) => {
          const isCompleted = index < currentStep;
          const isCurrent = index === currentStep;
          const isUpcoming = !isCompleted && !isCurrent;

          return (
            // eslint-disable-next-line react/no-array-index-key
            <React.Fragment key={index}>
              <li className="flex shrink-0 items-center gap-1.5">
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full text-paragraph-s font-semibold",
                    isCompleted && "bg-primary-500 text-white",
                    isCurrent && "bg-bg-200 text-text-primary",
                    isUpcoming &&
                      "border border-border-200 bg-transparent text-text-tertiary",
                  )}
                >
                  {isCompleted ? <CheckIcon className="size-4" /> : index + 1}
                </span>
                {showDescription ? (
                  <span className="flex flex-col items-start justify-center">
                    <span
                      className={cn(
                        "text-paragraph-s",
                        isCurrent
                          ? "font-medium text-text-primary"
                          : isCompleted
                            ? "text-text-primary"
                            : "text-text-tertiary",
                      )}
                    >
                      {step.label}
                    </span>
                    {step.description && (
                      <span className="text-caption text-text-tertiary">
                        {step.description}
                      </span>
                    )}
                  </span>
                ) : (
                  <span
                    className={cn(
                      "whitespace-nowrap text-paragraph-s",
                      isCurrent
                        ? "font-medium text-text-primary"
                        : isCompleted
                          ? "text-text-primary"
                          : "text-text-tertiary",
                    )}
                  >
                    {step.label}
                  </span>
                )}
              </li>
              {index < steps.length - 1 && (
                <ChevronIcon className="size-5 shrink-0 -scale-x-100 text-icon-900" />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    );
  },
);

Stepper.displayName = "Stepper";

export default Stepper;
