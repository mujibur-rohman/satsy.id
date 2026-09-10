"use client"

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { cn } from "@/lib/utils"

export interface FilterOption {
  label: string
  value: string
}

/** The one dropdown every dashboard filter uses: tasks, calendar, and after. */
export function FilterCombobox({
  label,
  value,
  onChange,
  options,
  disabled,
  emptyLabel,
  className,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: FilterOption[]
  disabled?: boolean
  emptyLabel: string
  className?: string
}) {
  // The whole option, not its id: Base UI reads `label` off the selected value
  // to fill the input, so a bare string shows "all" where "Semua tag" belongs.
  const selected = options.find((option) => option.value === value) ?? null

  return (
    <Combobox
      items={options}
      value={selected}
      onValueChange={(next) => next && onChange(next.value)}
      isItemEqualToValue={(option, current) => option.value === current.value}
      disabled={disabled}
    >
      <ComboboxInput
        aria-label={label}
        placeholder={label}
        disabled={disabled}
        className={cn("min-h-11 w-full sm:w-44", className)}
      />
      <ComboboxContent>
        <ComboboxEmpty>{emptyLabel}</ComboboxEmpty>
        <ComboboxList>
          {(option: FilterOption) => (
            <ComboboxItem key={option.value} value={option} className="min-h-11">
              {option.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
