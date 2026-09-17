"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const SliderColor = {
  BaseGray: "base-gray",
  Primary: "primary",
} as const;
export type SliderColor = (typeof SliderColor)[keyof typeof SliderColor];

/** Figma's own `Indicator` axis (`Slider`) / `Show Indicator` boolean (`Slider Bar`), unified into one enum — `None` covers `Show Indicator=False`. */
export const SliderTooltipPosition = {
  Top: "top",
  Bottom: "bottom",
  None: "none",
} as const;
export type SliderTooltipPosition = (typeof SliderTooltipPosition)[keyof typeof SliderTooltipPosition];

// ─── Config ───────────────────────────────────────────────────────────────────

const FILL_COLOR_CLASSES: Record<SliderColor, string> = {
  [SliderColor.BaseGray]: "bg-foreground-01",
  [SliderColor.Primary]: "bg-primary-500",
};

const HANDLE_RING_CLASSES: Record<SliderColor, string> = {
  [SliderColor.BaseGray]: "border-border-800",
  [SliderColor.Primary]: "border-primary-500",
};

const TOOLTIP_BG_CLASSES: Record<SliderColor, string> = {
  [SliderColor.BaseGray]: "bg-foreground-01",
  [SliderColor.Primary]: "bg-primary-500",
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SliderProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "color" | "defaultValue" | "onChange" | "value"> {
  /**
   * A single number renders one handle (Figma's `Slider Bar`, track filled
   * from `min`); a `[number, number]` tuple renders two handles (Figma's
   * `Slider`, track filled between them).
   */
  value?: number | [number, number];
  defaultValue?: number | [number, number];
  onChange?: (value: number | [number, number]) => void;
  min?: number;
  max?: number;
  step?: number;
  color?: SliderColor;
  tooltipPosition?: SliderTooltipPosition;
  /** Formats the tooltip/`aria-valuetext` content. Defaults to the raw number. */
  formatValue?: (value: number) => React.ReactNode;
  disabled?: boolean;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────
// A real draggable slider — not a port of Figma's static Value=0/10/20/.../100
// per-10 symbol set (`Slider Bar`) or its fixed 0-20/20-40/etc. range demos
// (`Slider`). Same "real component, not a port of the static preview"
// reasoning as `Pagination`'s page range and `Tabs`' item list: one
// implementation computes handle position from `value`/`min`/`max` for any
// number, and real pointer-drag + keyboard interaction drives it — none of
// which exists in the Figma prototype (necessary addition, same "real
// interactivity over a static Figma prop" call as `Dropdown`'s outside-click
// handling).

export const Slider = React.forwardRef<HTMLDivElement, SliderProps>(
  (
    {
      value,
      defaultValue,
      onChange,
      min = 0,
      max = 100,
      step = 1,
      color = SliderColor.BaseGray,
      tooltipPosition = SliderTooltipPosition.Top,
      formatValue = (v) => v,
      disabled = false,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const isRange = Array.isArray(value ?? defaultValue);
    const [internalValue, setInternalValue] = React.useState<
      number | [number, number]
    >(defaultValue ?? (isRange ? [min, max] : min));
    const isControlled = value !== undefined;
    const resolvedValue = isControlled ? value! : internalValue;
    const values: [number, number] = Array.isArray(resolvedValue)
      ? resolvedValue
      : [min, resolvedValue];

    const trackRef = React.useRef<HTMLDivElement>(null);
    const [activeHandle, setActiveHandle] = React.useState<0 | 1 | null>(null);

    const clamp = (raw: number) => Math.min(max, Math.max(min, raw));
    const snap = (raw: number) => Math.round((raw - min) / step) * step + min;

    const commit = (next: number | [number, number]) => {
      if (!isControlled) setInternalValue(next);
      onChange?.(next);
    };

    const setHandleValue = (handleIndex: 0 | 1, raw: number) => {
      const next = clamp(snap(raw));
      if (!isRange) {
        commit(next);
        return;
      }
      const [lo, hi] = values;
      if (handleIndex === 0) {
        commit([Math.min(next, hi), hi]);
      } else {
        commit([lo, Math.max(next, lo)]);
      }
    };

    const valueFromClientX = (clientX: number) => {
      const track = trackRef.current;
      if (!track) return min;
      const rect = track.getBoundingClientRect();
      const ratio = rect.width === 0 ? 0 : (clientX - rect.left) / rect.width;
      return min + ratio * (max - min);
    };

    const startDrag = (handleIndex: 0 | 1) => (event: React.PointerEvent) => {
      if (disabled) return;
      event.preventDefault();
      setActiveHandle(handleIndex);

      const handleMove = (moveEvent: PointerEvent) => {
        setHandleValue(handleIndex, valueFromClientX(moveEvent.clientX));
      };
      const handleUp = () => {
        setActiveHandle(null);
        document.removeEventListener("pointermove", handleMove);
        document.removeEventListener("pointerup", handleUp);
      };
      document.addEventListener("pointermove", handleMove);
      document.addEventListener("pointerup", handleUp);
    };

    // Clicking the track jumps the nearest handle to that position — standard
    // slider UX, not modeled in Figma (necessary addition, same reasoning as
    // the drag/keyboard handling above).
    const handleTrackClick = (event: React.MouseEvent<HTMLDivElement>) => {
      if (disabled || event.target !== trackRef.current) return;
      const clicked = valueFromClientX(event.clientX);
      const nearestHandle: 0 | 1 =
        isRange && Math.abs(clicked - values[1]) < Math.abs(clicked - values[0])
          ? 1
          : isRange
            ? 0
            : 1;
      setHandleValue(nearestHandle, clicked);
    };

    const handleKeyDown =
      (handleIndex: 0 | 1) => (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (disabled) return;
        const current = values[isRange ? handleIndex : 1];
        const nudge = (delta: number) => {
          event.preventDefault();
          setHandleValue(handleIndex, current + delta);
        };
        switch (event.key) {
          case "ArrowRight":
          case "ArrowUp":
            nudge(step);
            break;
          case "ArrowLeft":
          case "ArrowDown":
            nudge(-step);
            break;
          case "Home":
            event.preventDefault();
            setHandleValue(handleIndex, min);
            break;
          case "End":
            event.preventDefault();
            setHandleValue(handleIndex, max);
            break;
        }
      };

    const percent = (v: number) => ((clamp(v) - min) / (max - min || 1)) * 100;

    const fillStyle = isRange
      ? {
          left: `${percent(values[0])}%`,
          right: `${100 - percent(values[1])}%`,
        }
      : { left: 0, right: `${100 - percent(values[1])}%` };

    const renderHandle = (handleIndex: 0 | 1) => {
      const handleValue = values[isRange ? handleIndex : 1];
      const isActive = activeHandle === handleIndex;
      return (
        <div
          key={handleIndex}
          role="slider"
          tabIndex={disabled ? undefined : 0}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={handleValue}
          aria-valuetext={
            typeof formatValue(handleValue) === "string"
              ? (formatValue(handleValue) as string)
              : undefined
          }
          aria-disabled={disabled || undefined}
          onPointerDown={startDrag(handleIndex)}
          onKeyDown={handleKeyDown(handleIndex)}
          className={cn(
            "absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border bg-bg-0 shadow-button transition-transform",
            disabled ? "border-border-200" : HANDLE_RING_CLASSES[color],
            disabled
              ? "cursor-not-allowed"
              : "cursor-grab active:cursor-grabbing",
            isActive && "scale-110",
          )}
          style={{ left: `${percent(handleValue)}%` }}
        >
          {tooltipPosition !== SliderTooltipPosition.None && (
            <div
              className={cn(
                "pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-3xl px-2 py-0.5 text-[12px] leading-4 text-text-quaternary",
                TOOLTIP_BG_CLASSES[color],
                tooltipPosition === SliderTooltipPosition.Top
                  ? "-top-[26px]"
                  : "top-5",
              )}
            >
              {formatValue(handleValue)}
            </div>
          )}
        </div>
      );
    };

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        className={cn("relative flex w-full items-center py-3", className)}
      >
        <div
          ref={trackRef}
          onClick={handleTrackClick}
          className={cn(
            "relative h-1 w-full rounded-full bg-bg-100",
            disabled && "opacity-50",
          )}
        >
          <div
            className={cn(
              "absolute inset-y-0 rounded-full",
              FILL_COLOR_CLASSES[color],
            )}
            style={fillStyle}
          />
          {isRange && renderHandle(0)}
          {renderHandle(1)}
        </div>
      </div>
    );
  },
);

Slider.displayName = "Slider";

export default Slider;
