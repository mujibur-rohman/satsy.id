"use client"

import {
  Progress,
  ProgressIndicator,
  ProgressTrack,
} from "@/components/ui/progress"
import type { CurrentUser, Usage } from "@/lib/api/types"
import { formatDuration } from "@/lib/format"
import { useI18n } from "@/components/locale-provider"

interface Meter {
  label: string
  used: number
  limit: number | null
  format: (value: number) => string
  hint: string
}

const plain = (value: number) => String(value)

/**
 * Kuota terhadap batas paket (F11 §2). Angkanya diambil apa adanya dari API —
 * batasnya ditentukan di sana, dan menyalinnya ke sini berarti dua tempat yang
 * bisa berbeda pendapat soal berapa jatah seseorang.
 *
 * Dua ritme ditampilkan berdampingan karena paketnya memang punya dua:
 * pengingat dan tugas dihitung per hari, sisanya per bulan. Menyamarkan
 * bedanya akan membuat orang mengira jatah hariannya sudah habis sebulan.
 */
export function UsageMeters({
  usage,
  user,
}: {
  usage: Usage
  user: CurrentUser | null
}) {
  const { locale, t } = useI18n()
  const trial = user?.plan === "trial"

  const daily: Meter[] = [
    {
      label: t("Pengingat", "Reminders"),
      used: usage.remindersCreated,
      limit: usage.limits.remindersPerDay,
      format: plain,
      hint: t("Dibuat hari ini. Penuh lagi besok pagi.", "Created today. Refills tomorrow morning."),
    },
    {
      label: t("Tugas", "Tasks"),
      used: usage.tasksCreated,
      limit: usage.limits.tasksPerDay,
      format: plain,
      hint: t("Dibuat hari ini. Penuh lagi besok pagi.", "Created today. Refills tomorrow morning."),
    },
  ]

  const monthly: Meter[] = [
    {
      label: t("Giliran AI", "AI turns"),
      used: trial ? usage.trialAiTurns : usage.aiTurns,
      limit: trial ? usage.limits.trialAiTurns : usage.limits.aiTurns,
      format: plain,
      hint: trial
        ? t(
            "Selama masa coba, dihitung sejak trial dimulai.",
            "During the trial, counted from when the trial started."
          )
        : usage.tier === "free"
          ? t(
              "Kalau habis, pesanmu tetap tersimpan tapi Satsy berhenti membalas sampai bulan depan.",
              "When this runs out your messages are still saved, but Satsy stops replying until next month."
            )
          : t(
              "Pemakaian di atas batas wajar tetap dilayani dengan model hemat.",
              "Usage above the fair-use limit continues with an efficient model."
            ),
    },
    {
      label: t("Acara", "Events"),
      used: usage.eventsCreated,
      limit: usage.limits.eventsPerMonth,
      format: plain,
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
      hint: t(
        "Berkas yang dibacakan isinya.",
        "Files whose contents were read."
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-8">
      <MeterGroup
        title={t("Hari ini", "Today")}
        meters={daily}
        empty={t(
          "Paketmu tidak membatasi pembuatan harian.",
          "Your plan does not cap daily creation."
        )}
      />
      <MeterGroup title={t("Bulan ini", "This month")} meters={monthly} />
    </div>
  )
}

function MeterGroup({
  title,
  meters,
  empty,
}: {
  title: string
  meters: Meter[]
  empty?: string
}) {
  // Sebuah paket tanpa batas harian tidak perlu menampilkan dua meter kosong.
  const capped = meters.filter((meter) => meter.limit !== null)

  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-label text-muted-foreground">{title}</h3>

      {capped.length === 0 && empty ? (
        <p className="text-caption text-faint-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-6">
          {meters.map((meter) => (
            <MeterRow key={meter.label} meter={meter} />
          ))}
        </ul>
      )}
    </section>
  )
}

function MeterRow({ meter }: { meter: Meter }) {
  const { t } = useI18n()

  // Nol berarti fitur ini tidak ada di paketnya sama sekali — bukan kuota yang
  // habis. Bar 0/0 akan terbaca seperti kehabisan, yang salah arah: yang
  // dibutuhkan bukan menunggu bulan depan, tapi upgrade.
  const unavailable = meter.limit === 0

  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-label text-foreground">{meter.label}</span>
        <span className="text-caption text-muted-foreground">
          {unavailable
            ? t("Belum ada di paket ini", "Not on this plan")
            : meter.limit === null
              ? `${meter.format(meter.used)}${t(" · tanpa batas", " · unlimited")}`
              : t(
                  `${meter.format(meter.used)} dari ${meter.format(meter.limit)}`,
                  `${meter.format(meter.used)} of ${meter.format(meter.limit)}`
                )}
        </span>
      </div>

      {meter.limit === null || unavailable ? null : (
        <Progress
          value={Math.min(100, Math.round((meter.used / meter.limit) * 100))}
          aria-label={meter.label}
        >
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      )}

      <p className="text-caption text-faint-foreground">{meter.hint}</p>
    </li>
  )
}
