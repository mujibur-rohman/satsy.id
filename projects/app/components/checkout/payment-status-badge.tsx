"use client"

import {
  CheckIcon,
  ClockIcon,
  TimerOffIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import type { PaymentStatus } from "@/lib/api/types"
import { cn } from "@/lib/utils"

/** Status selalu ditulis dan diberi ikon, tidak hanya diwarnai. */
export function PaymentStatusBadge({
  status,
  className,
}: {
  status: PaymentStatus
  className?: string
}) {
  const { t } = useI18n()

  const look = {
    pending: {
      label: t("Menunggu bayar", "Awaiting payment"),
      icon: ClockIcon,
      tone: "bg-warning-tint text-warning-text",
    },
    paid: {
      label: t("Lunas", "Paid"),
      icon: CheckIcon,
      tone: "bg-success-tint text-success-text",
    },
    expired: {
      label: t("Kedaluwarsa", "Expired"),
      icon: TimerOffIcon,
      tone: "bg-muted text-muted-foreground",
    },
    failed: {
      label: t("Gagal", "Failed"),
      icon: XIcon,
      tone: "bg-destructive-tint text-destructive-text",
    },
    refunded: {
      label: t("Dikembalikan", "Refunded"),
      icon: Undo2Icon,
      tone: "bg-muted text-muted-foreground",
    },
  }[status]
  const Icon = look.icon

  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1 rounded-4xl px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
        look.tone,
        className
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {look.label}
    </span>
  )
}
