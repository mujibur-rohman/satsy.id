"use client"

import { CopyIcon } from "lucide-react"
import { toast } from "@/components/mantine/notifications"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/mantine/primitives"

/** Satu nilai yang biasanya diketik ulang di aplikasi lain, dengan tombol salin. */
export function CopyRow({
  label,
  value,
  displayValue = value,
}: {
  label: string
  value: string
  displayValue?: string
}) {
  const { t } = useI18n()

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(t(`${label} disalin`, `${label} copied`))
    } catch {
      toast.error(
        t(
          "Penyalinan diblokir browser. Salin manual dari layar.",
          "Copying was blocked by your browser. Copy it manually from the screen."
        )
      )
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background p-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-caption text-muted-foreground">{label}</span>
        <span className="text-body-lg break-all text-foreground" data-numeric>
          {displayValue}
        </span>
      </div>
      <Button
        variant="text"
        iconOnly
        className="min-h-12 min-w-12"
        onClick={copy}
        aria-label={t(
          `Salin ${label.toLowerCase()}`,
          `Copy ${label.toLowerCase()}`
        )}
      >
        <CopyIcon />
      </Button>
    </div>
  )
}
