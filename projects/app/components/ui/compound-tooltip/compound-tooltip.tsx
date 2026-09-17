"use client";

/**
 * CompoundTooltip — compound-API Tooltip using @radix-ui/react-tooltip.
 *
 * Uses Radix for proper floating positioning, keyboard/focus handling, and
 * `asChild` trigger support — things the pure-CSS `Tooltip` + `TooltipTrigger`
 * cannot provide.
 *
 * Styled with the same design tokens as the existing `Tooltip` component
 * (`bg-foreground-01`, `text-text-quaternary`, `rounded-sm`, matching arrow).
 *
 * API:
 *   // Compound (full control):
 *   <CompoundTooltipProvider>
 *     <CompoundTooltip>
 *       <CompoundTooltipTrigger asChild>
 *         <Button>Hover me</Button>
 *       </CompoundTooltipTrigger>
 *       <CompoundTooltipContent side="top">Tooltip text</CompoundTooltipContent>
 *     </CompoundTooltip>
 *   </CompoundTooltipProvider>
 *
 *   // Convenience wrapper (most common case):
 *   <SimpleCompoundTooltip content="Tooltip text" side="top">
 *     <Button>Hover me</Button>
 *   </SimpleCompoundTooltip>
 */

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import React from "react";

import { cn } from "@/lib/utils";
import { TooltipColor } from "../tooltip/tooltip";

// ─── Re-export TooltipColor so consumers import from one place ────────────────
export { TooltipColor };

// ─── Types ────────────────────────────────────────────────────────────────────

export type CompoundTooltipProviderProps = React.ComponentPropsWithoutRef<
  typeof TooltipPrimitive.Provider
>;

export type CompoundTooltipProps = React.ComponentPropsWithoutRef<
  typeof TooltipPrimitive.Root
>;

export type CompoundTooltipTriggerProps = React.ComponentPropsWithoutRef<
  typeof TooltipPrimitive.Trigger
>;

export interface CompoundTooltipContentProps
  extends React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content> {
  color?: TooltipColor;
  /** Show the arrow glyph. Defaults to true. */
  showArrow?: boolean;
}

export interface SimpleCompoundTooltipProps {
  /** Tooltip body text / content. */
  content: React.ReactNode;
  /** The trigger element. */
  children: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  delayDuration?: number;
  color?: TooltipColor;
  showArrow?: boolean;
  /** Merged onto the content bubble. */
  className?: string;
}

// ─── Design-token constants ────────────────────────────────────────────────────

const CONTENT_COLOR: Record<TooltipColor, string> = {
  [TooltipColor.DefaultGray]: "bg-foreground-01 text-text-quaternary",
  [TooltipColor.Primary]:     "bg-primary-50 text-primary-900",
};

const ARROW_COLOR: Record<TooltipColor, string> = {
  [TooltipColor.DefaultGray]: "fill-foreground-01",
  [TooltipColor.Primary]:     "fill-primary-50",
};

// ─── Components ───────────────────────────────────────────────────────────────

/** Wraps one or more `CompoundTooltip` instances. Place once near the top of your tree. */
const CompoundTooltipProvider = TooltipPrimitive.Provider;
CompoundTooltipProvider.displayName = "CompoundTooltipProvider";

/** Tooltip root — controls open state (controlled or uncontrolled). */
const CompoundTooltip = TooltipPrimitive.Root;
CompoundTooltip.displayName = "CompoundTooltip";

/** Tooltip trigger — use `asChild` to forward onto your own element. */
const CompoundTooltipTrigger = TooltipPrimitive.Trigger;
CompoundTooltipTrigger.displayName = "CompoundTooltipTrigger";

/**
 * Tooltip content bubble — portalled, positioned by Radix.
 * Styled to match `@merdeka/ui` `Tooltip`'s `DefaultGray` variant by default.
 */
const CompoundTooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  CompoundTooltipContentProps
>(
  (
    {
      className,
      sideOffset = 6,
      color = TooltipColor.DefaultGray,
      showArrow = true,
      children,
      ...props
    },
    ref,
  ) => (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
          // Shape
          "z-50 max-w-[250px] rounded-sm px-2.5 py-2",
          // Typography — matches Tooltip's plain layout
          "font-arimo text-[12px] leading-4",
          // Colors
          CONTENT_COLOR[color],
          // Animations
          "animate-in fade-in-0 zoom-in-95",
          "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          "data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1",
          "data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1",
          className,
        )}
        {...props}
      >
        {children}
        {showArrow && (
          <TooltipPrimitive.Arrow className={cn("h-[6px] w-[13px]", ARROW_COLOR[color])} />
        )}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  ),
);
CompoundTooltipContent.displayName = "CompoundTooltipContent";

/**
 * Convenience wrapper — composes Provider + Root + Trigger + Content.
 * Covers the most common usage: a single trigger element with a text tooltip.
 *
 *   <SimpleCompoundTooltip content="Save file" side="top">
 *     <Button>Save</Button>
 *   </SimpleCompoundTooltip>
 */
function SimpleCompoundTooltip({
  content,
  children,
  side = "top",
  align = "center",
  sideOffset = 6,
  delayDuration = 300,
  color = TooltipColor.DefaultGray,
  showArrow = true,
  className,
}: SimpleCompoundTooltipProps) {
  if (!content) return <>{children}</>;
  return (
    <CompoundTooltipProvider delayDuration={delayDuration}>
      <CompoundTooltip>
        <CompoundTooltipTrigger asChild>{children}</CompoundTooltipTrigger>
        <CompoundTooltipContent
          side={side}
          align={align}
          sideOffset={sideOffset}
          color={color}
          showArrow={showArrow}
          className={className}
        >
          {content}
        </CompoundTooltipContent>
      </CompoundTooltip>
    </CompoundTooltipProvider>
  );
}

export {
  CompoundTooltip,
  CompoundTooltipContent,
  CompoundTooltipProvider,
  CompoundTooltipTrigger,
  SimpleCompoundTooltip,
};
