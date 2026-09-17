"use client";

/**
 * CompoundAccordion — compound-API Accordion using @radix-ui/react-accordion,
 * styled to match the `Accordion` component's design tokens.
 *
 * Use when you need per-item control — custom triggers, multiple open items,
 * controlled state, or arbitrary content in the header row — things the flat
 * `Accordion` (single-item, title/icon/hintMessage props) can't support.
 *
 * API:
 *   <CompoundAccordion type="multiple" defaultValue={["a"]}>
 *     <CompoundAccordionItem value="a">
 *       <CompoundAccordionTrigger>Section A</CompoundAccordionTrigger>
 *       <CompoundAccordionContent>Content A</CompoundAccordionContent>
 *     </CompoundAccordionItem>
 *   </CompoundAccordion>
 */

import * as AccordionPrimitive from "@radix-ui/react-accordion";
import React from "react";

import { cn } from "@/lib/utils";

// ─── Chevron (same design as Accordion's ChevronDownIcon) ─────────────────────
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

// ─── Types ────────────────────────────────────────────────────────────────────

export type CompoundAccordionProps =
  | (React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Root> & {
      type: "single";
    })
  | (React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Root> & {
      type: "multiple";
    });

export type CompoundAccordionItemProps = React.ComponentPropsWithoutRef<
  typeof AccordionPrimitive.Item
>;

export interface CompoundAccordionTriggerProps
  extends React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger> {
  /** When false the default chevron icon is hidden — pass your own indicator inside children. */
  showChevron?: boolean;
}

export type CompoundAccordionContentProps = React.ComponentPropsWithoutRef<
  typeof AccordionPrimitive.Content
>;

// ─── Components ───────────────────────────────────────────────────────────────

/** Root — pass `type="single"` (one open at a time) or `type="multiple"`. */
const CompoundAccordion = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Root>,
  CompoundAccordionProps
>(({ className, ...props }, ref) => (
  <AccordionPrimitive.Root
    ref={ref}
    className={cn("flex w-full flex-col gap-2", className)}
    {...props}
  />
));
CompoundAccordion.displayName = "CompoundAccordion";

/**
 * Item — one accordion panel.
 * Matches the `Accordion` card: `bg-bg-0`, `border-border-200`, `rounded-md`,
 * `shadow-button` when collapsed.
 */
const CompoundAccordionItem = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Item>,
  CompoundAccordionItemProps
>(({ className, ...props }, ref) => (
  <AccordionPrimitive.Item
    ref={ref}
    className={cn(
      "w-full overflow-hidden rounded-md border border-solid border-border-200 bg-bg-0 font-arimo",
      "shadow-button data-[state=open]:shadow-none",
      className,
    )}
    {...props}
  />
));
CompoundAccordionItem.displayName = "CompoundAccordionItem";

/**
 * Trigger — the clickable header row.
 * Matches the `Accordion` button: `px-4 py-2.5`, `hover:bg-bg-0-hover`,
 * chevron rotates 180° when open.
 * Pass `showChevron={false}` and render your own indicator inside `children`.
 */
const CompoundAccordionTrigger = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Trigger>,
  CompoundAccordionTriggerProps
>(({ className, children, showChevron = true, ...props }, ref) => (
  <AccordionPrimitive.Header className="flex">
    <AccordionPrimitive.Trigger
      ref={ref}
      className={cn(
        "group flex w-full flex-1 items-center justify-between gap-3 px-4 py-2.5 text-left",
        "cursor-pointer outline-none transition-colors duration-150",
        "hover:bg-bg-0-hover",
        "focus-visible:relative focus-visible:z-10 focus-visible:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        // border separator only when open
        "data-[state=open]:border-b data-[state=open]:border-border-200",
        className,
      )}
      {...props}
    >
      {children}
      {showChevron && (
        <ChevronDownIcon
          className={cn(
            "size-6 shrink-0 text-icon-500 transition-transform duration-150",
            "group-data-[state=open]:rotate-180",
          )}
        />
      )}
    </AccordionPrimitive.Trigger>
  </AccordionPrimitive.Header>
));
CompoundAccordionTrigger.displayName = "CompoundAccordionTrigger";

/**
 * Content — the collapsible panel body.
 * Matches the `Accordion` panel: `px-4 pb-5 pt-3`, `text-paragraph-s`,
 * `text-text-secondary`. Animates open/close via Radix's `data-state`.
 */
const CompoundAccordionContent = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Content>,
  CompoundAccordionContentProps
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Content
    ref={ref}
    className={cn(
      "overflow-hidden text-paragraph-s text-text-secondary",
      "data-[state=open]:animate-accordion-down data-[state=closed]:animate-accordion-up",
      className,
    )}
    {...props}
  >
    <div className="px-4 pb-5 pt-3">{children}</div>
  </AccordionPrimitive.Content>
));
CompoundAccordionContent.displayName = "CompoundAccordionContent";

export {
  CompoundAccordion,
  CompoundAccordionContent,
  CompoundAccordionItem,
  CompoundAccordionTrigger,
};
export default CompoundAccordion;
