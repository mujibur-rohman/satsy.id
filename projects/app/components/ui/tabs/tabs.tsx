"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const TabsType = {
  Default: "default",
  Line: "line",
  Shadow: "shadow",
} as const;
export type TabsType = (typeof TabsType)[keyof typeof TabsType];

export const TabsSize = {
  SM: "sm",
  MD: "md",
  LG: "lg",
} as const;
export type TabsSize = (typeof TabsSize)[keyof typeof TabsSize];

export const TabsOrientation = {
  Horizontal: "horizontal",
  Vertical: "vertical",
} as const;
export type TabsOrientation = (typeof TabsOrientation)[keyof typeof TabsOrientation];

/** The active-indicator color axis — `Default` and `Line` types only, ignored by `Shadow` (Figma has no `Color` variant for it). */
export const TabsColor = {
  BaseGray: "base-gray",
  Primary: "primary",
} as const;
export type TabsColor = (typeof TabsColor)[keyof typeof TabsColor];

// ─── Config ───────────────────────────────────────────────────────────────────
// Padding/gap scale, standardized across `Default`/`Line`/`Shadow` from the
// `Default` type's numbers (directly verified, repeated identically across
// every Figma Size×Orientation cell). `Line`'s own generated code showed
// small, inconsistent deltas between its "active" and "inactive" cell
// instances — same "standardize, don't replicate a Figma-side inconsistency"
// call as `Chip`'s icon-slot padding and `StatusIndicator`'s pill padding.

const PADDING_CLASSES: Record<TabsOrientation, Record<TabsSize, string>> = {
  [TabsOrientation.Horizontal]: {
    [TabsSize.SM]: "gap-1.5 px-4 py-1.5",
    [TabsSize.MD]: "gap-1.5 px-4 py-2",
    [TabsSize.LG]: "gap-2 px-5 py-2.5",
  },
  [TabsOrientation.Vertical]: {
    [TabsSize.SM]: "gap-1.5 px-3 py-1.5",
    [TabsSize.MD]: "gap-1.5 px-3 py-2",
    [TabsSize.LG]: "gap-2 px-4 py-2.5",
  },
};

const TEXT_SIZE_CLASSES: Record<TabsSize, string> = {
  [TabsSize.SM]: "text-paragraph-s",
  [TabsSize.MD]: "text-paragraph-s",
  [TabsSize.LG]: "text-paragraph-m",
};

/** `Default`'s active border / `Line`'s active bar — verified for both types via the real Figma `Color` axis (border-b/l color for `Default`, bar color for `Line`); the label text itself stays `text-text-primary` for either color, only the indicator is tinted. */
const COLOR_CLASSES: Record<TabsColor, { border: string; bar: string }> = {
  [TabsColor.BaseGray]: {
    border: "border-foreground-01",
    bar: "bg-foreground-01",
  },
  [TabsColor.Primary]: { border: "border-primary-500", bar: "bg-primary-500" },
};

const SHADOW_CONTAINER_CLASSES: Record<
  TabsOrientation,
  Record<TabsSize, string>
> = {
  [TabsOrientation.Horizontal]: {
    [TabsSize.SM]: "gap-1 p-0.5",
    [TabsSize.MD]: "gap-1.5 p-1",
    [TabsSize.LG]: "gap-1.5 p-1",
  },
  [TabsOrientation.Vertical]: {
    [TabsSize.SM]: "gap-2 p-1",
    [TabsSize.MD]: "gap-2 p-1",
    [TabsSize.LG]: "gap-2 p-1",
  },
};

const SHADOW_PILL_CLASSES: Record<TabsSize, string> = {
  [TabsSize.SM]: "gap-1.5 px-2 py-0.5",
  [TabsSize.MD]: "gap-1.5 px-4 py-1",
  [TabsSize.LG]: "gap-1.5 px-4 py-1.5",
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TabsItem {
  value: string;
  label: React.ReactNode;
  /**
   * Leading icon slot. Figma's `_Tabs Base` sub-component exposes separate
   * `iconLeft`/`iconRight` toggles (a generic "settings" gear demo icon on
   * either side) — collapsed here into one consumer-supplied slot, same
   * "type axis collapsed into a slot" convention as `Chip`'s `icon` prop.
   */
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "color" | "onChange"> {
  /** The tabs to render, in order. */
  items: TabsItem[];
  /** Controlled selected value — matches an `items[].value`. */
  value?: string;
  /** Uncontrolled initial value. Defaults to the first item's value. */
  defaultValue?: string;
  onChange?: (value: string) => void;
  type?: TabsType;
  size?: TabsSize;
  orientation?: TabsOrientation;
  /** `Default`/`Line` types only. */
  color?: TabsColor;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────
// A real ARIA `tablist`/`tab` strip driven by `items` — not a port of the
// Figma frame's hardcoded 6/7-tab demo row, same "real component, not a
// static preview" reasoning as `Pagination`'s page range and `Stepper`'s step
// list. Only the strip itself is in scope, same as `Stepper`: rendering the
// selected panel's content is left to the consumer, keyed off `value`.

export const Tabs = React.forwardRef<HTMLDivElement, TabsProps>(
  (
    {
      items,
      value,
      defaultValue,
      onChange,
      type = TabsType.Default,
      size = TabsSize.MD,
      orientation = TabsOrientation.Horizontal,
      color = TabsColor.BaseGray,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const [internalValue, setInternalValue] = React.useState(
      defaultValue ?? items[0]?.value,
    );
    const isControlled = value !== undefined;
    const activeValue = isControlled ? value : internalValue;

    const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

    const selectTab = (item: TabsItem) => {
      if (item.disabled) return;
      if (!isControlled) setInternalValue(item.value);
      onChange?.(item.value);
    };

    // Real roving-focus arrow-key navigation — the standard WAI-ARIA Tabs
    // pattern, not modeled in Figma's static frame (necessary addition, same
    // "real interactivity over a static Figma prop" call as `Dropdown`'s
    // outside-click/Escape handling).
    const handleKeyDown = (
      event: React.KeyboardEvent<HTMLButtonElement>,
      index: number,
    ) => {
      const isVertical = orientation === TabsOrientation.Vertical;
      const forwardKey = isVertical ? "ArrowDown" : "ArrowRight";
      const backwardKey = isVertical ? "ArrowUp" : "ArrowLeft";
      if (event.key !== forwardKey && event.key !== backwardKey) return;
      if (items.every((item) => item.disabled)) return;

      event.preventDefault();
      const direction = event.key === forwardKey ? 1 : -1;
      let next = index;
      do {
        next = (next + direction + items.length) % items.length;
      } while (items[next].disabled && next !== index);

      selectTab(items[next]);
      tabRefs.current[next]?.focus();
    };

    const isVertical = orientation === TabsOrientation.Vertical;
    const isShadow = type === TabsType.Shadow;
    const isLine = type === TabsType.Line;
    const colorClasses = COLOR_CLASSES[color];

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        role="tablist"
        aria-orientation={orientation}
        className={cn(
          "flex",
          isVertical
            ? isShadow
              ? "flex-col items-stretch"
              : "flex-col items-start"
            : "items-center",
          isShadow && [
            "rounded-sm bg-bg-100",
            SHADOW_CONTAINER_CLASSES[orientation][size],
            isVertical && "w-full",
          ],
          className,
        )}
      >
        {items.map((item, index) => {
          const isActive = item.value === activeValue;
          const labelClasses = cn(
            TEXT_SIZE_CLASSES[size],
            "whitespace-nowrap font-medium",
            isActive ? "text-text-primary" : "text-text-tertiary",
          );

          const tabRef = (el: HTMLButtonElement | null) => {
            tabRefs.current[index] = el;
          };
          const commonProps = {
            type: "button" as const,
            role: "tab" as const,
            "aria-selected": isActive,
            "aria-disabled": item.disabled || undefined,
            disabled: item.disabled,
            tabIndex: isActive ? 0 : -1,
            onClick: () => selectTab(item),
            onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) =>
              handleKeyDown(event, index),
          };

          if (isShadow) {
            return (
              <button
                key={item.value}
                ref={tabRef}
                {...commonProps}
                className={cn(
                  "flex items-center rounded-xs",
                  isVertical ? "justify-start" : "justify-center",
                  SHADOW_PILL_CLASSES[size],
                  isVertical && "w-full",
                  isActive
                    ? "bg-bg-0 shadow-[0px_1px_1.5px_rgba(20,28,37,0.05)]"
                    : !item.disabled && "hover:bg-bg-0-hover",
                  item.disabled && "cursor-not-allowed opacity-50",
                )}
              >
                {item.icon}
                <span className={labelClasses}>{item.label}</span>
              </button>
            );
          }

          if (isLine) {
            const bar = (
              <span
                className={cn(
                  colorClasses.bar,
                  isVertical
                    ? "h-full w-0.5 shrink-0 rounded-r-sm"
                    : "h-0.5 w-full shrink-0 rounded-t-sm",
                )}
              />
            );
            return (
              <button
                key={item.value}
                ref={tabRef}
                {...commonProps}
                className={cn(
                  "flex items-center",
                  isVertical
                    ? "flex-row justify-start"
                    : "flex-col justify-center",
                  PADDING_CLASSES[orientation][size],
                  item.disabled && "cursor-not-allowed opacity-50",
                )}
              >
                {isVertical && isActive && bar}
                <span className="flex items-center gap-1.5">
                  {item.icon}
                  <span className={labelClasses}>{item.label}</span>
                </span>
                {!isVertical && isActive && bar}
              </button>
            );
          }

          // Default type
          return (
            <button
              key={item.value}
              ref={tabRef}
              {...commonProps}
              className={cn(
                "flex items-center border-solid",
                isVertical ? "justify-start" : "justify-center",
                PADDING_CLASSES[orientation][size],
                isVertical
                  ? isActive
                    ? cn("border-l-2", colorClasses.border)
                    : "border-l border-border-200"
                  : isActive
                    ? cn("border-b-2", colorClasses.border)
                    : "border-b border-border-200",
                !isActive &&
                  !item.disabled &&
                  "hover:border-border-200-hover hover:bg-bg-0-hover",
                item.disabled && "cursor-not-allowed opacity-50",
              )}
            >
              {item.icon}
              <span className={labelClasses}>{item.label}</span>
            </button>
          );
        })}
      </div>
    );
  },
);

Tabs.displayName = "Tabs";

export default Tabs;
