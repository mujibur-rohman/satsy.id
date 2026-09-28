"use client"

import { useId } from "react"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

export function DashboardSelect({
  label,
  value,
  options,
  onChange,
  className,
  hideLabel = false,
  disabled = false,
}: {
  label: string
  value: string
  options: [string, string][]
  onChange: (value: string) => void
  className?: string
  hideLabel?: boolean
  disabled?: boolean
}) {
  const id = useId()

  return (
    <Field className={cn("min-w-0", className)}>
      <FieldLabel htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </FieldLabel>
      <Select
        items={options.map(([optionValue, optionLabel]) => ({
          value: optionValue,
          label: optionLabel,
        }))}
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          if (next !== null) onChange(next)
        }}
      >
        <SelectTrigger id={id} className="min-h-11 w-full min-w-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          alignItemWithTrigger={false}
          align="start"
          className="max-h-60 min-w-0"
        >
          <SelectGroup>
            {options.map(([optionValue, optionLabel]) => (
              <SelectItem
                key={optionValue}
                value={optionValue}
                className="min-h-11"
              >
                {optionLabel}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}
