"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { Radio, RadioColor, RadioSize } from "./radio";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RadioGroupItem {
  value: string;
  label?: React.ReactNode;
  helperText?: string;
  disabled?: boolean;
}

export interface RadioGroupProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "color" | "onChange"> {
  /** The radio items to render */
  items: RadioGroupItem[];
  /** HTML `name` attribute shared by all radios — required for native browser grouping */
  name: string;
  /** Fill color when selected — propagated to every item */
  color?: RadioColor;
  size?: RadioSize;
  /** Controlled selected value */
  value?: string;
  /** Uncontrolled initial selected value */
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Error state propagated to every item */
  error?: boolean;
  /** Disables all items (per-item `disabled` in `RadioGroupItem` still applies) */
  disabled?: boolean;
  orientation?: "vertical" | "horizontal";
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function RadioGroup({
  items,
  name,
  color = RadioColor.BaseGray,
  size = RadioSize.MD,
  value,
  defaultValue,
  onChange,
  error = false,
  disabled = false,
  orientation = "vertical",
  className,
  ...props
}: RadioGroupProps) {
  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = React.useState(
    defaultValue ?? "",
  );
  const selectedValue = isControlled ? value : uncontrolledValue;

  return (
    <div
      {...props}
      role="radiogroup"
      className={cn(
        "flex font-arimo",
        orientation === "vertical" ? "flex-col gap-3" : "flex-row flex-wrap gap-4",
        className,
      )}
    >
      {items.map((item) => (
        <Radio
          key={item.value}
          name={name}
          value={item.value}
          color={color}
          size={size}
          error={error}
          disabled={disabled || item.disabled}
          label={item.label}
          helperText={item.helperText}
          checked={selectedValue === item.value}
          onChange={() => {
            if (!isControlled) setUncontrolledValue(item.value);
            onChange?.(item.value);
          }}
        />
      ))}
    </div>
  );
}

RadioGroup.displayName = "RadioGroup";

export default RadioGroup;
