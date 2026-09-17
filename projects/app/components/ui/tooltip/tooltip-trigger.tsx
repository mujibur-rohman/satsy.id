"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { Tooltip, TooltipColor, TooltipArrowPosition, type TooltipAction } from "./tooltip";

// ─── Enums ────────────────────────────────────────────────────────────────────

/** Where the tooltip appears relative to the trigger icon — the inverse of `TooltipArrowPosition` (the arrow always points back at the trigger). */
export const TooltipTriggerPlacement = {
  Default: "default",
  Right: "right",
  Left: "left",
  DownCenter: "down-center",
  DownRight: "down-right",
  DownLeft: "down-left",
  UpCenter: "up-center",
  UpRight: "up-right",
  UpLeft: "up-left",
} as const;
export type TooltipTriggerPlacement = (typeof TooltipTriggerPlacement)[keyof typeof TooltipTriggerPlacement];

// ─── Config ───────────────────────────────────────────────────────────────────

const PLACEMENT_TO_ARROW: Record<TooltipTriggerPlacement, TooltipArrowPosition> = {
  [TooltipTriggerPlacement.Default]: TooltipArrowPosition.None,
  [TooltipTriggerPlacement.Right]: TooltipArrowPosition.Left,
  [TooltipTriggerPlacement.Left]: TooltipArrowPosition.Right,
  [TooltipTriggerPlacement.DownCenter]: TooltipArrowPosition.UpCenter,
  [TooltipTriggerPlacement.DownRight]: TooltipArrowPosition.UpRight,
  [TooltipTriggerPlacement.DownLeft]: TooltipArrowPosition.UpLeft,
  [TooltipTriggerPlacement.UpCenter]: TooltipArrowPosition.DownCenter,
  [TooltipTriggerPlacement.UpRight]: TooltipArrowPosition.DownRight,
  [TooltipTriggerPlacement.UpLeft]: TooltipArrowPosition.DownLeft,
};

const PLACEMENT_WRAPPER_CLASSES: Record<TooltipTriggerPlacement, string> = {
  [TooltipTriggerPlacement.Default]: "left-1/2 top-full mt-2 -translate-x-1/2",
  [TooltipTriggerPlacement.Right]: "left-full top-1/2 ml-2 -translate-y-1/2",
  [TooltipTriggerPlacement.Left]: "right-full top-1/2 mr-2 -translate-y-1/2",
  [TooltipTriggerPlacement.DownCenter]: "left-1/2 top-full mt-2 -translate-x-1/2",
  [TooltipTriggerPlacement.DownRight]: "left-0 top-full mt-2",
  [TooltipTriggerPlacement.DownLeft]: "right-0 top-full mt-2",
  [TooltipTriggerPlacement.UpCenter]: "bottom-full left-1/2 mb-2 -translate-x-1/2",
  [TooltipTriggerPlacement.UpRight]: "bottom-full left-0 mb-2",
  [TooltipTriggerPlacement.UpLeft]: "bottom-full right-0 mb-2",
};

// ─── Local icon ───────────────────────────────────────────────────────────────

/** Default trigger glyph — traced from the real downloaded "Subtract" vector, a filled circle with the "i" cut out of it (same `fill-rule="evenodd"` cutout technique as `Alert`'s `SuccessIcon`/`ErrorIcon`). */
function InfoFillIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10 20C15.5228 20 20 15.5228 20 10C20 4.47715 15.5228 0 10 0C4.47715 0 0 4.47715 0 10C0 15.5228 4.47715 20 10 20ZM10 7C10.5523 7 11 6.55228 11 6C11 5.44772 10.5523 5 10 5C9.44772 5 9 5.44772 9 6C9 6.55228 9.44772 7 10 7ZM10 9C9.44772 9 9 9.44772 9 10V14C9 14.5523 9.44772 15 10 15C10.5523 15 11 14.5523 11 14V10C11 9.44772 10.5523 9 10 9Z"
        fill="currentColor"
      />
    </svg>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TooltipTriggerProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, "color" | "content" | "title"> {
  /** Tooltip body text. */
  content: React.ReactNode;
  /** Presence renders the "Rich" tooltip layout — forwarded to `Tooltip`. */
  title?: React.ReactNode;
  actions?: TooltipAction[];
  color?: TooltipColor;
  placement?: TooltipTriggerPlacement;
  /** Overrides the default info-circle glyph. */
  icon?: React.ReactNode;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────
// Composes `Tooltip` (per the CLAUDE.md "reuse existing components" rule)
// behind a real hover/focus-triggered icon — Figma's 18 symbols are static
// (icon + tooltip both permanently visible, one symbol per `State`), so the
// show/hide behavior itself is a necessary addition, same "real interactivity
// over a static Figma prop" call as `Dropdown`'s open/close handling.

export const TooltipTrigger = React.forwardRef<HTMLSpanElement, TooltipTriggerProps>(
  (
    {
      content,
      title,
      actions,
      color = TooltipColor.DefaultGray,
      placement = TooltipTriggerPlacement.DownCenter,
      icon,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const [isVisible, setIsVisible] = React.useState(false);
    const rootProps = props as React.HTMLAttributes<HTMLSpanElement>;

    return (
      <span
        ref={ref}
        {...props}
        id={id}
        className={cn("relative inline-flex", className)}
        onMouseEnter={(event) => {
          rootProps.onMouseEnter?.(event);
          setIsVisible(true);
        }}
        onMouseLeave={(event) => {
          rootProps.onMouseLeave?.(event);
          setIsVisible(false);
        }}
        onFocus={(event) => {
          rootProps.onFocus?.(event);
          setIsVisible(true);
        }}
        onBlur={(event) => {
          rootProps.onBlur?.(event);
          setIsVisible(false);
        }}
      >
        <span tabIndex={0} className="inline-flex size-[18px] cursor-default text-icon-500">
          {icon ?? <InfoFillIcon className="size-full" />}
        </span>
        {isVisible && (
          <Tooltip
            title={title}
            actions={actions}
            color={color}
            arrowPosition={PLACEMENT_TO_ARROW[placement]}
            className={cn("absolute z-10", PLACEMENT_WRAPPER_CLASSES[placement])}
          >
            {content}
          </Tooltip>
        )}
      </span>
    );
  },
);

TooltipTrigger.displayName = "TooltipTrigger";

export default TooltipTrigger;
