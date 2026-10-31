"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { ProgressBarBase, ProgressBarBaseColor } from "./progress-bar-base";

// ─── Enums ────────────────────────────────────────────────────────────────────

/**
 * Figma's own axis name, kept verbatim rather than "corrected" to
 * `stacked`/`inline`: it describes how the label/percentage rows stack
 * relative to the track, not the track's own orientation (the track is
 * always a horizontal bar in both modes). `Vertical` = label row above the
 * track, percentage below it as its own hint row. `Horizontal` = label,
 * track, and percentage all share one row.
 */
export const ProgressBarOrientation = {
  Vertical: "vertical",
  Horizontal: "horizontal",
} as const;
export type ProgressBarOrientation = (typeof ProgressBarOrientation)[keyof typeof ProgressBarOrientation];

// ─── Local icon ───────────────────────────────────────────────────────────────
// The percentage indicator's small "in progress" glyph — traced from the real
// downloaded vector (an 8-ray burst, not a ring arc like the standalone
// `Spinner` component's glyph; confirmed by downloading and diffing). Driven
// by a real `animate-spin` instead of Figma's single static frame, same "real
// motion over a static Figma asset" call as `Spinner`. Kept local (not in the
// shared `icons.tsx`) since nothing else in the library uses this glyph — same
// convention as `Dropdown`'s local `ChevronDownIcon` and `Accordion`'s local
// `ChevronDownIcon`/`WarningTriangleIcon`.
function ProgressSpinnerIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M8.00002 0.75V2.25M13.1265 2.87348L12.0659 3.93414M15.25 7.99998H13.75M13.1265 13.1265L12.0659 12.0659M8.00002 13.75V15.25M3.93416 12.0659L2.8735 13.1265M2.25 7.99998H0.75M3.93416 3.93414L2.8735 2.87348"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ProgressBarProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "color"> {
  /** Percent complete, 0–100. Clamped internally — out-of-range values never overflow or invert the fill. */
  value: number;
  /** Track fill color, forwarded to the underlying `ProgressBarBase`. */
  color?: ProgressBarBaseColor;
  orientation?: ProgressBarOrientation;
  /** Row above (Vertical) or beside (Horizontal) the track, e.g. "Uploading...". Omit to hide the row. */
  label?: React.ReactNode;
  /** Hint line below the track, e.g. "178MB of 445MB". `Vertical` orientation only — Figma has no `Horizontal` + hint combination. */
  hint?: React.ReactNode;
  /** Shows the "n%" readout + spinning glyph beside the track. */
  showPercentage?: boolean;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const ProgressBar = React.forwardRef<HTMLDivElement, ProgressBarProps>(
  (
    {
      value,
      color = ProgressBarBaseColor.DefaultPrimary,
      orientation = ProgressBarOrientation.Vertical,
      label,
      hint,
      showPercentage = true,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const isHorizontal = orientation === ProgressBarOrientation.Horizontal;
    const clamped = Math.min(100, Math.max(0, value));

    const percentageIndicator = showPercentage && (
      <div className="flex shrink-0 items-center gap-1">
        <p className="text-paragraph-s font-medium text-text-primary tabular-nums text-right">
          {clamped}%
        </p>
        <ProgressSpinnerIcon className="size-6 shrink-0 animate-spin text-icon-900" />
      </div>
    );

    const track = (
      <ProgressBarBase
        value={clamped}
        aria-hidden="true"
        color={color}
        className={isHorizontal ? "min-w-px flex-1" : undefined}
      />
    );

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={props["aria-label"] ?? (typeof label === "string" ? label : undefined)}
        className={cn(
          "flex w-full",
          isHorizontal ? "items-center gap-2" : "flex-col items-start gap-1",
          className,
        )}
      >
        {!isHorizontal && (label || showPercentage) && (
          <div className="flex w-full items-center justify-between gap-2">
            {label && (
              <p className="flex-1 text-paragraph-s font-medium text-text-primary">
                {label}
              </p>
            )}
            {percentageIndicator}
          </div>
        )}
        {isHorizontal && label && (
          <p className="shrink-0 text-paragraph-s font-medium text-text-primary">
            {label}
          </p>
        )}
        {track}
        {isHorizontal && percentageIndicator}
        {!isHorizontal && hint && (
          <p className="text-paragraph-s text-text-tertiary">{hint}</p>
        )}
      </div>
    );
  },
);

ProgressBar.displayName = "ProgressBar";

export default ProgressBar;
