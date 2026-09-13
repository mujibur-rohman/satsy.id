"use client"

import { cn } from "@/lib/utils"

export interface Choice<T extends string> {
  value: T
  title: string
  description?: string
  /** Sisi kanan kartu, biasanya harga. */
  aside?: React.ReactNode
  badge?: string
  icon?: React.ReactNode
}

/**
 * Sekumpulan radio yang tampil sebagai kartu. Tetap `<input type="radio">`
 * sungguhan, jadi panah keyboard, pembaca layar, dan form bekerja tanpa
 * ditiru ulang.
 */
export function ChoiceGroup<T extends string>({
  legend,
  name,
  value,
  onChange,
  options,
  className,
}: {
  legend: string
  name: string
  value: T
  onChange: (value: T) => void
  options: Choice<T>[]
  className?: string
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-3 text-h3 text-foreground">{legend}</legend>
      <div className={cn("grid gap-3", className)}>
        {options.map((option) => (
          <label
            key={option.value}
            className="group flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors duration-150 hover:border-border-strong has-[:checked]:border-primary has-[:checked]:bg-[color-mix(in_oklch,var(--card),var(--primary)_6%)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className="flex size-5 shrink-0 items-center justify-center rounded-full border border-muted-foreground group-has-[:checked]:border-primary"
            >
              <span className="size-2.5 rounded-full bg-primary opacity-0 group-has-[:checked]:opacity-100" />
            </span>
            {option.icon ? (
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-background text-foreground [&_svg]:size-5"
              >
                {option.icon}
              </span>
            ) : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2 text-label font-semibold text-foreground">
                {option.title}
                {option.badge ? (
                  <span className="rounded-4xl bg-success-tint px-2 py-0.5 text-[11px] font-semibold text-success-text">
                    {option.badge}
                  </span>
                ) : null}
              </span>
              {option.description ? (
                <span className="text-caption text-muted-foreground">
                  {option.description}
                </span>
              ) : null}
            </span>
            {option.aside ? (
              <span className="shrink-0 text-right">{option.aside}</span>
            ) : null}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
