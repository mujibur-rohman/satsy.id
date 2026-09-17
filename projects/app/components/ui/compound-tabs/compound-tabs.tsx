"use client";

/**
 * CompoundTabs — compound-API Tabs using @radix-ui/react-tabs, styled with the
 * same design tokens as the flat-API `Tabs` component.
 *
 * Use this when you need individual tab control (disabled per tab, className
 * per trigger, forceMount on content, etc.) — things the flat-API Tabs can't
 * support because it takes a flat `items[]` array.
 *
 * API mirrors shadcn/ui convention:
 *   <CompoundTabs defaultValue="a">
 *     <CompoundTabsList type={TabsType.Shadow} size={TabsSize.MD}>
 *       <CompoundTabsTrigger value="a">Tab A</CompoundTabsTrigger>
 *       <CompoundTabsTrigger value="b" disabled>Tab B</CompoundTabsTrigger>
 *     </CompoundTabsList>
 *     <CompoundTabsContent value="a">Panel A</CompoundTabsContent>
 *     <CompoundTabsContent value="b">Panel B</CompoundTabsContent>
 *   </CompoundTabs>
 */

import * as TabsPrimitive from "@radix-ui/react-tabs";
import React from "react";

import { cn } from "@/lib/utils";
import {
  TabsColor,
  TabsOrientation,
  TabsSize,
  TabsType,
} from "../tabs/tabs";

// ─── Types ────────────────────────────────────────────────────────────────────

export type CompoundTabsProps = React.ComponentPropsWithoutRef<
  typeof TabsPrimitive.Root
>;

export interface CompoundTabsListProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> {
  tabsType?: TabsType;
  size?: TabsSize;
  orientation?: TabsOrientation;
}

export interface CompoundTabsTriggerProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> {
  tabsType?: TabsType;
  size?: TabsSize;
  orientation?: TabsOrientation;
  color?: TabsColor;
}

export type CompoundTabsContentProps = React.ComponentPropsWithoutRef<
  typeof TabsPrimitive.Content
>;

// ─── Design-token constants (mirrored from tabs.tsx) ─────────────────────────
// `Default`/`Line` share one padding scale — verified against Figma node
// 785-8477 (Default's numbers, standardized across Line the same way the
// flat `Tabs` component documents doing). `Shadow` gets its own, smaller
// per-size pill padding — the Default-sized numbers were wrong for it.

const PADDING: Record<TabsOrientation, Record<TabsSize, string>> = {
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

const SHADOW_LIST_PADDING: Record<TabsOrientation, Record<TabsSize, string>> =
  {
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

/** `Shadow` pill padding — orientation-agnostic (same numbers Horizontal or Vertical per Figma). */
const SHADOW_PILL_PADDING: Record<TabsSize, string> = {
  [TabsSize.SM]: "gap-1.5 px-2 py-0.5",
  [TabsSize.MD]: "gap-1.5 px-4 py-1",
  [TabsSize.LG]: "gap-1.5 px-4 py-1.5",
};

const TEXT_SIZE: Record<TabsSize, string> = {
  [TabsSize.SM]: "text-paragraph-s",
  [TabsSize.MD]: "text-paragraph-s",
  [TabsSize.LG]: "text-paragraph-m",
};

// Pre-composed literal state-selector classes (not built via template
// interpolation) so Tailwind's static content scanner can actually find
// `data-[state=active]:border-foreground-01` etc. as a complete token —
// `` `data-[state=active]:${x}` `` would never appear verbatim in source.
const COLOR: Record<TabsColor, { activeBorder: string; bar: string }> = {
  [TabsColor.BaseGray]: {
    activeBorder: "data-[state=active]:border-foreground-01",
    bar: "bg-foreground-01",
  },
  [TabsColor.Primary]: {
    activeBorder: "data-[state=active]:border-primary-500",
    bar: "bg-primary-500",
  },
};

// ─── Components ───────────────────────────────────────────────────────────────

/** Root — thin pass-through to Radix Root. No visual changes. */
const CompoundTabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  CompoundTabsProps
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Root ref={ref} className={cn(className)} {...props} />
));
CompoundTabs.displayName = "CompoundTabs";

/** List — renders the tab strip with the same container styles as `Tabs`. */
const CompoundTabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  CompoundTabsListProps
>(
  (
    {
      className,
      tabsType = TabsType.Shadow,
      size = TabsSize.MD,
      orientation = TabsOrientation.Horizontal,
      ...props
    },
    ref,
  ) => {
    const isVertical = orientation === TabsOrientation.Vertical;
    const isShadow = tabsType === TabsType.Shadow;
    return (
      <TabsPrimitive.List
        ref={ref}
        className={cn(
          "inline-flex font-arimo",
          isVertical
            ? isShadow
              ? "flex-col items-stretch"
              : "flex-col items-start"
            : "flex-row items-center",
          isShadow &&
            cn("rounded-sm bg-bg-100", SHADOW_LIST_PADDING[orientation][size], isVertical && "w-full"),
          (tabsType === TabsType.Line || tabsType === TabsType.Default) && "gap-0",
          className,
        )}
        {...props}
      />
    );
  },
);
CompoundTabsList.displayName = "CompoundTabsList";

/**
 * Trigger — renders a single tab button.
 * Accepts `type`, `size`, `orientation`, `color` to match the visual output of
 * the flat-API `Tabs` component. Falls back to `TabsType.Shadow` MD Horizontal.
 */
const CompoundTabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  CompoundTabsTriggerProps
>(
  (
    {
      className,
      tabsType = TabsType.Shadow,
      size = TabsSize.MD,
      orientation = TabsOrientation.Horizontal,
      color = TabsColor.BaseGray,
      children,
      ...props
    },
    ref,
  ) => {
    const isVertical = orientation === TabsOrientation.Vertical;
    const textSize = TEXT_SIZE[size];
    const colorClasses = COLOR[color];

    const base = cn(
      "inline-flex items-center whitespace-nowrap font-arimo font-medium",
      "cursor-pointer transition-all duration-150 outline-none",
      "disabled:pointer-events-none disabled:opacity-50",
      textSize,
    );

    // ── Shadow ────────────────────────────────────────────────────────────────
    if (tabsType === TabsType.Shadow) {
      return (
        <TabsPrimitive.Trigger
          ref={ref}
          className={cn(
            base,
            "justify-center rounded-xs",
            SHADOW_PILL_PADDING[size],
            isVertical && "w-full",
            "text-text-tertiary hover:bg-bg-0-hover",
            "data-[state=active]:bg-bg-0 data-[state=active]:shadow-[0px_1px_1.5px_rgba(20,28,37,0.05)] data-[state=active]:text-text-primary",
            className,
          )}
          {...props}
        >
          {children}
        </TabsPrimitive.Trigger>
      );
    }

    // ── Line ──────────────────────────────────────────────────────────────────
    if (tabsType === TabsType.Line) {
      return (
        <TabsPrimitive.Trigger
          ref={ref}
          // `group` — the active-state bar below is a child span whose
          // visibility depends on this trigger's own data-state, so it needs
          // the Tailwind `group` marker to resolve `group-data-[state=active]`.
          className={cn(
            base,
            "group",
            isVertical ? "flex-row justify-start" : "flex-col justify-center",
            PADDING[orientation][size],
            "text-text-tertiary hover:text-text-primary",
            "data-[state=active]:text-text-primary",
            className,
          )}
          {...props}
        >
          <span className="flex items-center gap-1.5">{children}</span>
          {/* active bar — Radix triggers don't support ::after on SVG, so we use a sibling span */}
          <span
            className={cn(
              "shrink-0 transition-opacity duration-150",
              isVertical ? "h-full w-0.5 rounded-r-sm" : "h-0.5 w-full rounded-t-sm",
              colorClasses.bar,
              "opacity-0 group-data-[state=active]:opacity-100",
            )}
            aria-hidden
          />
        </TabsPrimitive.Trigger>
      );
    }

    // ── Default (border indicator) ────────────────────────────────────────────
    return (
      <TabsPrimitive.Trigger
        ref={ref}
        className={cn(
          base,
          "flex items-center border-solid",
          PADDING[orientation][size],
          isVertical ? "justify-start" : "justify-center",
          isVertical
            ? cn("border-l border-border-200", "data-[state=active]:border-l-2", colorClasses.activeBorder)
            : cn("border-b border-border-200", "data-[state=active]:border-b-2", colorClasses.activeBorder),
          "hover:border-border-200-hover hover:bg-bg-0-hover",
          "data-[state=active]:text-text-primary",
          className,
        )}
        {...props}
      >
        {children}
      </TabsPrimitive.Trigger>
    );
  },
);
CompoundTabsTrigger.displayName = "CompoundTabsTrigger";

/** Content — thin pass-through to Radix Content with a top margin. */
const CompoundTabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  CompoundTabsContentProps
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn("mt-3 outline-none", className)}
    {...props}
  />
));
CompoundTabsContent.displayName = "CompoundTabsContent";

export { CompoundTabs, CompoundTabsContent, CompoundTabsList, CompoundTabsTrigger };
// Re-export enums so consumers can import everything from one place.
export { TabsColor, TabsOrientation, TabsSize, TabsType };
