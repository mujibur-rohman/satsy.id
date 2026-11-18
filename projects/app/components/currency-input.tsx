"use client"

import { NumberInput, type NumberInputProps } from "@mantine/core"
import { forwardRef } from "react"

interface CurrencyInputProps extends Omit<
  NumberInputProps,
  | "value"
  | "defaultValue"
  | "onChange"
  | "prefix"
  | "suffix"
  | "thousandSeparator"
  | "decimalSeparator"
> {
  /** Canonical numeric string, without the currency symbol or grouping. */
  value: string
  onChange: (value: string) => void
}

/** Rupiah formatting is presentation only; forms receive the unformatted amount. */
export const CurrencyInput = forwardRef<HTMLInputElement, CurrencyInputProps>(
  function CurrencyInput({ value, onChange, ...props }, ref) {
    return (
      <NumberInput
        {...props}
        ref={ref}
        value={value}
        onChange={(next) => onChange(String(next))}
        prefix="Rp "
        thousandSeparator="."
        decimalSeparator=","
        allowedDecimalSeparators={[","]}
        valueIsNumericString
        hideControls
        withKeyboardEvents={false}
        clampBehavior="none"
        inputMode="numeric"
        min={1}
        max={2147483647}
        // Preserve invalid signs/fractions for validation instead of silently changing the amount.
        allowNegative
        allowDecimal
        onPasteCapture={(event) => {
          const text = event.clipboardData.getData("text").trim()
          if (
            !/^-?(?:Rp\s*)?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/i.test(text)
          ) {
            event.preventDefault()
            event.stopPropagation()
            onChange("")
          }
        }}
      />
    )
  }
)
