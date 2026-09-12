"use client"

import { useI18n } from "@/components/locale-provider"
import { Progress } from "@/components/ui/progress"
import type { Usage } from "@/lib/api/types"
import { formatDuration } from "@/lib/format"

interface Meter {
  label: string
  used: number
  limit: number | null
  format: (value: number) => string
  period: string
  hint: string
}

const plain = (value: number) => String(value)

/**
 * Kuota terhadap batas paket (F11 §2). Angkanya diambil apa adanya dari API,
 * sehingga dashboard selalu mengikuti batas yang benar untuk paket pengguna.
 * Periode ditulis pada setiap meter karena pengingat dan tugas dihitung per
 * hari, sedangkan pemakaian lain dihitung per bulan.
 */
export function UsageMeters({ usage }: { usage: Usage }) {
  const { locale, t } = useI18n()

  const meters: Meter[] = [
    {
      label: t("Pengingat", "Reminders"),
      used: usage.remindersCreated,
      limit: usage.limits.remindersPerDay,
      format: plain,
      period: t("Hari ini", "Today"),
      hint: t(
        "Dibuat hari ini. Penuh lagi besok pagi.",
        "Created today. Refills tomorrow morning."
      ),
    },
    {
      label: t("Tugas", "Tasks"),
      used: usage.tasksCreated,
      limit: usage.limits.tasksPerDay,
      format: plain,
      period: t("Hari ini", "Today"),
      hint: t(
        "Dibuat hari ini. Penuh lagi besok pagi.",
        "Created today. Refills tomorrow morning."
      ),
    },
    {
      label: t("Acara", "Events"),
      used: usage.eventsCreated,
      limit: usage.limits.eventsPerMonth,
      format: plain,
      period: t("Bulan ini", "This month"),
      hint: t(
        "Acara yang kamu buat sendiri. Yang ditarik dari Google Calendar tidak dihitung.",
        "Events you created. Anything pulled in from Google Calendar is not counted."
      ),
    },
    {
      label: "Voice note",
      used: usage.sttSeconds,
      limit: usage.limits.sttSeconds,
      format: (value) => formatDuration(value, locale),
      period: t("Bulan ini", "This month"),
      hint: t(
        "Total durasi rekaman yang Satsy dengarkan.",
        "Total recording time Satsy listened to."
      ),
    },
    {
      label: t("Foto & dokumen", "Photos & documents"),
      used: usage.fileReads,
      limit: usage.limits.fileReads,
      format: plain,
      period: t("Bulan ini", "This month"),
      hint: t(
        "Berkas yang dibacakan isinya.",
        "Files whose contents were read."
      ),
    },
  ]

  return (
    <section aria-label={t("Meter pemakaian", "Usage meters")}>
      <ul className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
        {meters.map((meter) => (
          <MeterRow key={meter.label} meter={meter} />
        ))}
      </ul>
    </section>
  )
}

function MeterRow({ meter }: { meter: Meter }) {
  const { t } = useI18n()
  const unavailable = meter.limit === 0
  const value = unavailable
    ? t("Belum ada di paket ini", "Not on this plan")
    : meter.limit === null
      ? t(
          `${meter.format(meter.used)}, tanpa batas`,
          `${meter.format(meter.used)}, unlimited`
        )
      : t(
          `${meter.format(meter.used)} dari ${meter.format(meter.limit)}`,
          `${meter.format(meter.used)} of ${meter.format(meter.limit)}`
        )

  return (
    <li className="flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-col gap-1 min-[420px]:flex-row min-[420px]:items-start min-[420px]:justify-between min-[420px]:gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-label text-foreground">{meter.label}</span>
          <span className="text-caption text-faint-foreground">
            {meter.period}
          </span>
        </div>
        <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
          {value}
        </span>
      </div>

      {meter.limit === null || unavailable ? null : (
        <Progress
          value={Math.min(100, Math.round((meter.used / meter.limit) * 100))}
          aria-label={`${meter.label}, ${value}`}
        />
      )}

      <p className="max-w-[52ch] text-caption text-faint-foreground">
        {meter.hint}
      </p>
    </li>
  )
}
