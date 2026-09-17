"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { Typography, TypographyVariant, TypographyWeight } from "../typography";

// ─── Chevron ──────────────────────────────────────────────────────────────────
// Traced from Figma's "nav-arrow-down" vector — same "single glyph + CSS
// rotation" convention as Dropdown's local ChevronDownIcon and CheckboxTree's
// local ChevronIcon (points down by default, flips to point up via
// `rotate-180` when open, instead of shipping the separate nav-arrow-up asset
// Figma uses for the "Opened"/"Focused" variants).

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M6 9L12 15L18 9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Traced from Figma's "warning-triangle" vector used in the hint message row. */
function WarningTriangleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M7.05 2.13 1.18 12.25c-.32.55.08 1.25.72 1.25h11.73c.64 0 1.04-.7.72-1.25L8.48 2.13c-.32-.55-1.11-.55-1.43 0Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.75 6.25v2.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M7.75 10.75h.0075"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AccordionProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** Header text */
  title: React.ReactNode;
  /** Leading icon, rendered at 24px — omit to render no leading icon */
  icon?: React.ReactNode;
  /** Warning line under the title (e.g. "2 issues") — omit to hide the row entirely */
  hintMessage?: React.ReactNode;
  /** Content revealed when open */
  children?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  /** Merged onto the root card */
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Accordion = React.forwardRef<HTMLDivElement, AccordionProps>(
  (
    {
      title,
      icon,
      hintMessage,
      children,
      open,
      defaultOpen = false,
      onOpenChange,
      disabled = false,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const isControlled = open !== undefined;
    const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
    const isOpen = isControlled ? !!open : uncontrolledOpen;

    const generatedId = React.useId();
    const panelId = `${id ?? generatedId}-panel`;

    const toggle = () => {
      const next = !isOpen;
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    };

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        className={cn(
          "w-full overflow-hidden rounded-md border border-solid bg-bg-0 font-arimo",
          disabled ? "border-border-disabled shadow-button" : "border-border-200",
          !disabled && !isOpen && "shadow-button",
          className,
        )}
      >
        <button
          type="button"
          disabled={disabled}
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={toggle}
          className={cn(
            "flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left outline-none transition-colors duration-150",
            disabled ? "cursor-not-allowed" : "cursor-pointer hover:bg-bg-0-hover",
            "focus-visible:relative focus-visible:z-10 focus-visible:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-3">
            {icon && (
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center [&>svg]:size-6",
                  disabled ? "text-icon-300" : "text-icon-500",
                )}
              >
                {icon}
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
              <Typography
                as="span"
                variant={TypographyVariant.ParagraphM}
                weight={TypographyWeight.Medium}
                className={disabled ? "text-text-disabled" : "text-text-primary"}
              >
                {title}
              </Typography>
              {hintMessage && (
                <span className="flex items-center gap-1.5">
                  <WarningTriangleIcon
                    className={cn(
                      "size-4 shrink-0",
                      disabled ? "text-text-disabled" : "text-warning-500",
                    )}
                  />
                  <Typography
                    as="span"
                    variant={TypographyVariant.ParagraphS}
                    className={disabled ? "text-text-disabled" : "text-text-tertiary"}
                  >
                    {hintMessage}
                  </Typography>
                </span>
              )}
            </span>
          </span>
          <ChevronDownIcon
            className={cn(
              "size-6 shrink-0 transition-transform duration-150",
              disabled ? "text-icon-300" : "text-icon-500",
              isOpen && "rotate-180",
            )}
          />
        </button>

        {isOpen && (
          <div
            id={panelId}
            className="border-t border-border-200 px-4 pb-5 pt-3 text-paragraph-s text-text-secondary"
          >
            {children}
          </div>
        )}
      </div>
    );
  },
);

Accordion.displayName = "Accordion";

export default Accordion;
