"use client";

/**
 * CompoundRadioGroup — compound-API RadioGroup using @radix-ui/react-radio-group.
 *
 * Styled to exactly match the flat `Radio` component's dot visual:
 *   - MD: size-5 circle | SM: size-4 circle (matches radioButtonVariants)
 *   - Unchecked: bg-bg-0 border-border-300 hover:bg-bg-50
 *   - Checked:   bg-foreground-01 (BaseGray) / bg-primary-500 (Primary) — inner dot bg-current text-icon-0
 *   - Disabled unchecked: bg-bg-0 border-border-disabled
 *   - Disabled checked:   bg-bg-disabled inner dot text-icon-300
 *   - Focus ring: shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]
 *
 * Use when you need full compound control — custom label markup, per-item
 * className, disabled per item, react-hook-form FormField integration —
 * things the flat `RadioGroup` (items[] array) can't support.
 *
 * API:
 *   <CompoundRadioGroup value={val} onValueChange={setVal}>
 *     <div className="flex items-center gap-2">
 *       <CompoundRadioGroupItem value="a" id="a" />
 *       <label htmlFor="a">Option A</label>
 *     </div>
 *   </CompoundRadioGroup>
 */

import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import React from "react";

import { cn } from "@/lib/utils";
import { RadioColor, RadioSize } from "../radio/radio";

export { RadioColor, RadioSize };

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CompoundRadioGroupProps
  extends React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root> {
  orientation?: "vertical" | "horizontal";
}

export interface CompoundRadioGroupItemProps
  extends React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item> {
  /** Size of the radio dot — matches RadioSize from the flat Radio component */
  size?: RadioSize;
  /** Fill color when checked — matches RadioColor from the flat Radio component */
  color?: RadioColor;
}

// ─── CompoundRadioGroup ───────────────────────────────────────────────────────
// Matches flat RadioGroup's container: flex flex-col gap-3 / flex flex-row flex-wrap gap-4

const CompoundRadioGroup = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Root>,
  CompoundRadioGroupProps
>(({ className, orientation = "vertical", ...props }, ref) => (
  <RadioGroupPrimitive.Root
    ref={ref}
    className={cn(
      "flex font-arimo",
      orientation === "vertical" ? "flex-col gap-3" : "flex-row flex-wrap gap-4",
      className,
    )}
    {...props}
  />
));
CompoundRadioGroup.displayName = "CompoundRadioGroup";

// ─── CompoundRadioGroupItem ───────────────────────────────────────────────────
// Renders the radio dot matching `radioButtonVariants` exactly.
// Pair with a <label> for text — this component renders only the dot.

const CompoundRadioGroupItem = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Item>,
  CompoundRadioGroupItemProps
>(
  (
    {
      className,
      size = RadioSize.MD,
      color = RadioColor.BaseGray,
      ...props
    },
    ref,
  ) => (
    <RadioGroupPrimitive.Item
      ref={ref}
      className={cn(
        // Base — matches radioButtonVariants base
        "group relative flex shrink-0 cursor-pointer items-center justify-center",
        "rounded-full border border-solid transition-colors duration-150 ease-in-out",
        "focus-visible:outline-none",
        "focus-visible:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
        // Size — matches radioButtonVariants size variants
        size === RadioSize.MD ? "size-5" : "size-4",
        // Unchecked state — bg-bg-0 border-border-300 hover:bg-bg-50
        "bg-bg-0 border-border-300 hover:bg-bg-50",
        // Checked state — border-transparent + color fill
        color === RadioColor.Primary
          ? "data-[state=checked]:bg-primary-500 data-[state=checked]:border-transparent data-[state=checked]:hover:bg-primary-600"
          : "data-[state=checked]:bg-foreground-01 data-[state=checked]:border-transparent data-[state=checked]:hover:bg-foreground-03",
        // Disabled unchecked
        "data-[disabled]:cursor-not-allowed data-[disabled]:bg-bg-0 data-[disabled]:border-border-disabled data-[disabled]:hover:bg-bg-0",
        // Disabled checked — overrides fill
        "data-[state=checked]:data-[disabled]:bg-bg-disabled",
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="flex items-center justify-center">
        {/* Inner dot — matches radioDotVariants: absolute rounded-full bg-current */}
        <span
          className={cn(
            "rounded-full bg-current",
            size === RadioSize.MD ? "size-2.5" : "size-2",
            // text-icon-0 (white) normally; text-icon-300 when disabled
            "text-icon-0 group-data-[disabled]:text-icon-300",
          )}
        />
      </RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  ),
);
CompoundRadioGroupItem.displayName = "CompoundRadioGroupItem";

export { CompoundRadioGroup, CompoundRadioGroupItem };
