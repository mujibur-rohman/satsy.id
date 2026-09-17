"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const TooltipColor = {
  Primary: "primary",
  DefaultGray: "default-gray",
} as const;
export type TooltipColor = (typeof TooltipColor)[keyof typeof TooltipColor];

export const TooltipArrowPosition = {
  None: "none",
  DownCenter: "down-center",
  DownLeft: "down-left",
  DownRight: "down-right",
  UpCenter: "up-center",
  UpLeft: "up-left",
  UpRight: "up-right",
  Left: "left",
  Right: "right",
} as const;
export type TooltipArrowPosition = (typeof TooltipArrowPosition)[keyof typeof TooltipArrowPosition];

// ─── Config ───────────────────────────────────────────────────────────────────

const BODY_COLOR_CLASSES: Record<TooltipColor, string> = {
  [TooltipColor.Primary]: "bg-primary-50 text-primary-900",
  [TooltipColor.DefaultGray]: "bg-foreground-01 text-text-quaternary",
};

const ARROW_COLOR_CLASSES: Record<TooltipColor, string> = {
  [TooltipColor.Primary]: "text-primary-50",
  [TooltipColor.DefaultGray]: "text-foreground-01",
};

/**
 * Arrow placement — a real absolutely-positioned overlay rather than a port
 * of Figma's flex-reordering-per-position structure (the arrow sits as a
 * plain flex sibling before/after the body, row vs. column, depending on
 * position). Absolute positioning covers all 8 placements from one glyph
 * with one rotation per position instead of 8 different flex layouts.
 */
const ARROW_POSITION_CLASSES: Partial<Record<TooltipArrowPosition, string>> = {
  [TooltipArrowPosition.DownCenter]:
    "bottom-0 left-1/2 -translate-x-1/2 translate-y-full",
  [TooltipArrowPosition.DownLeft]: "bottom-0 left-4 translate-y-full",
  [TooltipArrowPosition.DownRight]: "bottom-0 right-4 translate-y-full",
  [TooltipArrowPosition.UpCenter]:
    "top-0 left-1/2 -translate-x-1/2 -translate-y-full rotate-180",
  [TooltipArrowPosition.UpLeft]: "top-0 left-4 -translate-y-full rotate-180",
  [TooltipArrowPosition.UpRight]: "top-0 right-4 -translate-y-full rotate-180",
  [TooltipArrowPosition.Left]:
    "left-1 top-1/2 -translate-x-full -translate-y-1/2 rotate-90",
  [TooltipArrowPosition.Right]:
    "right-1 top-1/2 translate-x-full -translate-y-1/2 -rotate-90",
};

// ─── Local icon ───────────────────────────────────────────────────────────────

/** Traced from the real downloaded "Polygon Arrow" vector — one glyph, rotated per position (same "single glyph, transform for direction" convention as `Pagination`'s `ChevronIcon`). */
function TooltipArrowGlyph({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 13 6"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M7.20711 5.29289C6.81658 5.68342 6.18342 5.68342 5.79289 5.29289L0.500001 0L12.5 1.04907e-06L7.20711 5.29289Z"
        fill="currentColor"
      />
    </svg>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TooltipAction {
  label: string;
  onClick?: () => void;
}

export interface TooltipProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "color" | "title"> {
  /** Body text. */
  children: React.ReactNode;
  /** Presence renders the "Rich" layout (title + stacked description) — same "presence controls the row" convention as `Accordion`'s `hintMessage`. Omit for the plain "Default" layout. */
  title?: React.ReactNode;
  /** "Rich" layout only — presence renders the CTA row below the description. */
  actions?: TooltipAction[];
  color?: TooltipColor;
  arrowPosition?: TooltipArrowPosition;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Tooltip = React.forwardRef<HTMLDivElement, TooltipProps>(
  (
    {
      children,
      title,
      actions,
      color = TooltipColor.DefaultGray,
      arrowPosition = TooltipArrowPosition.DownCenter,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const isRich = title !== undefined;

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        role="tooltip"
        className={cn("relative inline-block max-w-[250px]", className)}
      >
        <div
          className={cn(
            "rounded-sm",
            BODY_COLOR_CLASSES[color],
            isRich
              ? "flex flex-col items-start gap-2 px-4 py-3"
              : "flex items-center justify-center px-2.5 py-2",
          )}
        >
          {isRich ? (
            <>
              <div className="flex w-full flex-col items-start gap-1">
                <p className="w-full text-paragraph-s font-medium">{title}</p>
                <p className="w-full text-[12px] leading-4">{children}</p>
              </div>
              {actions && actions.length > 0 && (
                <div className="flex items-start gap-3 pb-1.5">
                  {actions.map((action, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={action.onClick}
                      className="whitespace-nowrap text-paragraph-s font-medium text-primary-600"
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="flex-1 text-[12px] leading-4">{children}</p>
          )}
        </div>
        {arrowPosition !== TooltipArrowPosition.None && (
          <TooltipArrowGlyph
            className={cn(
              "absolute block h-[6px] w-[13px]",
              ARROW_COLOR_CLASSES[color],
              ARROW_POSITION_CLASSES[arrowPosition],
            )}
          />
        )}
      </div>
    );
  },
);

Tooltip.displayName = "Tooltip";

export default Tooltip;
