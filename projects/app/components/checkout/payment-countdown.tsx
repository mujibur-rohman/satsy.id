"use client"

import * as React from "react"

import { useI18n } from "@/components/locale-provider"
import { formatDateTime } from "@/lib/format"

/** Tenggat dan sisa waktunya. Saat habis, polling di atasnya yang mengganti layar. */
export function PaymentCountdown({
  expiresAt,
  timeZone,
}: {
  expiresAt: string
  timeZone?: string
}) {
  const { locale, t } = useI18n()
  const deadline = new Date(expiresAt).getTime()
  const [now, setNow] = React.useState(() => Date.now())

  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const left = Math.max(0, Math.floor((deadline - now) / 1000))
  const hours = Math.floor(left / 3600)
  const minutes = Math.floor((left % 3600) / 60)
  const seconds = left % 60
  const clock =
    hours > 0
      ? `${hours}:${pad(minutes)}:${pad(seconds)}`
      : `${pad(minutes)}:${pad(seconds)}`

  return (
    <p className="text-label text-muted-foreground">
      {t(
        `Bayar sebelum ${formatDateTime(expiresAt, timeZone)}`,
        `Pay before ${formatDateTime(expiresAt, timeZone, locale)}`
      )}{" "}
      ·{" "}
      <span
        className="font-semibold text-foreground"
        data-numeric
        role="timer"
        aria-label={t("Sisa waktu", "Time left")}
      >
        {clock}
      </span>
    </p>
  )
}

function pad(value: number): string {
  return String(value).padStart(2, "0")
}
