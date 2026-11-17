"use client"
import { Select } from "@mantine/core"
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
  return (
    <Select
      label={hideLabel ? undefined : label}
      aria-label={label}
      value={value}
      data={options.map(([value, label]) => ({ value, label }))}
      onChange={(next) => {
        if (next !== null) onChange(next)
      }}
      className={className}
      disabled={disabled}
      allowDeselect={false}
      comboboxProps={{ position: "bottom-start" }}
    />
  )
}
