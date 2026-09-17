"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { Checkbox } from "../checkbox/checkbox";
import { Radio } from "../radio/radio";
import { ToggleSwitch } from "../toggle-switch/toggle-switch";
import { Typography, TypographyVariant, TypographyWeight } from "../typography";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const CheckboxCardsType = {
  Checkbox: "checkbox",
  Radio: "radio",
  ToggleSwitch: "toggle-switch",
} as const;
export type CheckboxCardsType = (typeof CheckboxCardsType)[keyof typeof CheckboxCardsType];

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CheckboxCardsProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "size" | "color" | "type" | "title"
  > {
  /** Which control renders at the trailing edge of the card */
  type?: CheckboxCardsType;
  /** Rendered inside the 40px "featured icon" bubble at the leading edge — the bubble is omitted entirely if not passed */
  icon?: React.ReactNode;
  title: React.ReactNode;
  /** Rendered below the title; omitted entirely if not passed */
  description?: React.ReactNode;
  /** Controlled/uncontrolled selected state — same convention as `Checkbox`/`Radio`/`ToggleSwitch` */
  checked?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────
// A thin composition layer, not a new control: the trailing checkbox/radio/toggle
// is the real `Checkbox`/`Radio`/`ToggleSwitch` component, rendered via its own
// `label` slot so it keeps sole ownership of the `<input>`, hover/focus-visible
// styling and disabled handling. CheckboxCards only supplies (a) content for
// that `label` slot — the featured icon + title/description — and (b) a
// className override that turns its root `<label>` into the full card (border,
// padding, selected/hover/focus chrome). `flex-row-reverse` is what moves the
// control to the trailing edge, since the box still renders before the label
// content in the underlying component's own JSX.

export const CheckboxCards = React.forwardRef<
  HTMLInputElement,
  CheckboxCardsProps
>(
  (
    {
      className,
      type = CheckboxCardsType.Checkbox,
      icon,
      title,
      description,
      disabled = false,
      checked,
      defaultChecked,
      onChange,
      id,
      ...props
    },
    ref,
  ) => {
    const isControlled = checked !== undefined;
    const [uncontrolledChecked, setUncontrolledChecked] = React.useState(
      !!defaultChecked,
    );
    const isChecked = isControlled ? !!checked : uncontrolledChecked;

    const content = (
      <span className="flex min-w-0 flex-1 items-center gap-2.5">
        {icon && (
          <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-b from-bg-50 to-bg-100 shadow-[0_0_0_2px_#ffffff,0_0_0_3px_#f2f4f7]">
            {icon}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
          <Typography
            as="span"
            variant={TypographyVariant.ParagraphM}
            weight={TypographyWeight.Medium}
            className="w-full break-words text-text-primary"
          >
            {title}
          </Typography>
          {description && (
            <Typography
              as="span"
              variant={TypographyVariant.ParagraphS}
              className="w-full break-words text-text-secondary"
            >
              {description}
            </Typography>
          )}
        </span>
      </span>
    );

    const cardClassName = cn(
      "w-full flex-row-reverse items-start justify-between gap-2.5 rounded-lg border border-solid bg-bg-0 p-4",
      !disabled &&
        !isChecked &&
        "hover:border-border-100-hover hover:bg-bg-0-hover",
      "focus-within:border-foreground-01 focus-within:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
      isChecked ? "border-foreground-04" : "border-border-200",
      disabled && "opacity-40",
      className,
    );

    const commonProps = {
      id,
      checked: isChecked,
      disabled,
      className: cardClassName,
      label: content,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        if (!isControlled) setUncontrolledChecked(event.target.checked);
        onChange?.(event);
      },
      ...props,
    };

    if (type === CheckboxCardsType.Radio) {
      return <Radio ref={ref} {...commonProps} />;
    }
    if (type === CheckboxCardsType.ToggleSwitch) {
      return <ToggleSwitch ref={ref} {...commonProps} />;
    }
    return <Checkbox ref={ref} {...commonProps} />;
  },
);

CheckboxCards.displayName = "CheckboxCards";

export default CheckboxCards;
