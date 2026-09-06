"use client"

import {
  Progress,
  ProgressIndicator,
  ProgressTrack,
} from "@/components/ui/progress"
import type { CurrentUser, Usage } from "@/lib/api/types"
import { formatDuration } from "@/lib/format"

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
  const trial = user?.plan === "trial"
  const meters: Meter[] = [
    {
      label: "Giliran AI",
      used: trial ? usage.trialAiTurns : usage.aiTurns,
      limit: trial ? usage.limits.trialAiTurns : null,
      format: plain,
      hint: trial
        ? "Selama masa coba, dihitung sejak trial dimulai."
        : "Pemakaian di atas batas wajar tetap dilayani dengan model hemat.",
    },
    {
      label: "Capture",
      used: usage.captures,
      limit: usage.limits.captures,
      format: plain,
      hint: "Item baru yang dibuat dari obrolan.",
    },
    {
      label: "Voice note",
      used: usage.sttSeconds,
      limit: usage.limits.sttSeconds,
      format: formatDuration,
      hint: "Total durasi rekaman yang Satsy dengarkan.",
    },
    {
      label: "Foto & dokumen",
      used: usage.fileReads,
      limit: usage.limits.fileReads,
      format: plain,
      hint: "Berkas yang dibacakan isinya.",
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
                ? " · tanpa batas"
                : ` dari ${meter.format(meter.limit)}`}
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
