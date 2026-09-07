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
 * Kuota bulan berjalan (F11 §2). Angkanya diambil apa adanya dari API —
 * batasnya ditentukan di sana, dan menyalinnya ke sini berarti dua tempat yang
 * bisa berbeda pendapat soal berapa jatah seseorang.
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
  const meters: Meter[] = [
    {
      label: t("Giliran AI", "AI turns"),
      used: trial ? usage.trialAiTurns : usage.aiTurns,
      limit: trial ? usage.limits.trialAiTurns : null,
      format: plain,
      hint: trial
        ? t(
            "Selama masa coba, dihitung sejak trial dimulai.",
            "During the trial, counted from when the trial started."
          )
        : t(
            "Pemakaian di atas batas wajar tetap dilayani dengan model hemat.",
            "Usage above the fair-use limit continues with an efficient model."
          ),
    },
    {
      label: "Capture",
      used: usage.captures,
      limit: usage.limits.captures,
      format: plain,
      hint: t(
        "Item baru yang dibuat dari obrolan.",
        "New items created from chat."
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
    <ul className="flex flex-col gap-6">
      {meters.map((meter) => (
        <li key={meter.label} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-label text-foreground">{meter.label}</span>
            <span className="text-caption text-muted-foreground">
              {meter.format(meter.used)}
              {meter.limit === null
                ? t(" · tanpa batas", " · unlimited")
                : t(
                    ` dari ${meter.format(meter.limit)}`,
                    ` of ${meter.format(meter.limit)}`
                  )}
            </span>
          </div>

          {meter.limit === null ? null : (
            <Progress
              value={Math.min(
                100,
                Math.round((meter.used / meter.limit) * 100)
              )}
              aria-label={meter.label}
            >
              <ProgressTrack>
                <ProgressIndicator />
              </ProgressTrack>
            </Progress>
          )}

          <p className="text-caption text-faint-foreground">{meter.hint}</p>
        </li>
      ))}
    </ul>
  )
}
