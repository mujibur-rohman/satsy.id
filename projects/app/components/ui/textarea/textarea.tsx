"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { InfoCircleIcon } from "../icons";
import { Typography, TypographyVariant, TypographyWeight } from "../typography";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
  label?: string;
  /** Rendered below the field; red when `error` is true */
  helperText?: string;
  /** Shows a live `n/maxLength` counter bottom-right — requires `maxLength` */
  showCharacterCount?: boolean;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      error = false,
      label,
      helperText,
      showCharacterCount = false,
      maxLength,
      value,
      defaultValue,
      onChange,
      disabled = false,
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const textareaId = id ?? generatedId;
    const [length, setLength] = React.useState(
      () => String(value ?? defaultValue ?? "").length,
    );

    React.useEffect(() => {
      if (value !== undefined) setLength(String(value).length);
    }, [value]);

    return (
      <div className={cn("flex w-full flex-col gap-2", className)}>
        {label && (
          <Typography
            as="label"
            htmlFor={textareaId}
            variant={TypographyVariant.ParagraphS}
            weight={TypographyWeight.Medium}
            className="text-text-primary"
          >
            {label}
          </Typography>
        )}

        <div className="relative w-full">
          <textarea
            ref={ref}
            id={textareaId}
            disabled={disabled}
            maxLength={maxLength}
            value={value}
            defaultValue={defaultValue}
            aria-invalid={error || undefined}
            onChange={(event) => {
              setLength(event.target.value.length);
              onChange?.(event);
            }}
            className={cn(
              "min-h-[120px] w-full resize-none rounded-md border border-solid bg-bg-0 py-2.5 pl-3 pr-2 font-arimo",
              "text-paragraph-m text-text-primary placeholder:text-text-tertiary outline-none shadow-button",
              "transition-colors duration-150 ease-in-out",
              error
                ? "border-error-500"
                : "border-border-200 hover:border-border-300 " +
                    "focus:border-foreground-01 focus:shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#ced2da]",
              disabled &&
                "pointer-events-none border-bg-disabled bg-bg-disabled text-text-disabled",
              showCharacterCount && maxLength !== undefined && "pb-6",
            )}
            {...props}
          />
          {showCharacterCount && maxLength !== undefined && (
            <Typography
              as="span"
              variant={TypographyVariant.Caption}
              className="pointer-events-none absolute bottom-2 right-3 text-text-tertiary"
            >
              {length}/{maxLength}
            </Typography>
          )}
        </div>

        {helperText && (
          <div className="flex items-center gap-1">
            {error && <InfoCircleIcon className="text-error-500" />}
            <Typography
              as="p"
              variant={TypographyVariant.ParagraphS}
              className={error ? "text-error-500" : "text-text-tertiary"}
            >
              {helperText}
            </Typography>
          </div>
        )}
      </div>
    );
  },
);

Textarea.displayName = "Textarea";

export default Textarea;
