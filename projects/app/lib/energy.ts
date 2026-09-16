/**
 * Aturan tampilan energy, satu tempat untuk sidebar dan halaman langganan.
 *
 * Ambang "hampir habis" sama dengan yang dipakai API untuk memberi tahu di
 * chat (10% dari jatah, minimal 1), supaya dashboard dan Satsy tidak pernah
 * memakai kata berbeda untuk angka yang sama.
 */

import type { EnergySummary } from "@/lib/api/types"

export type EnergyLevel = "ok" | "low" | "empty"

export function energyLevel(
  energy: Pick<EnergySummary, "limit" | "remaining">
): EnergyLevel {
  if (energy.remaining <= 0) return "empty"
  if (energy.remaining <= Math.max(1, Math.ceil(energy.limit * 0.1)))
    return "low"
  return "ok"
}

/** Persentase sisa, dibulatkan, untuk bar progres. */
export function energyPercent(
  energy: Pick<EnergySummary, "limit" | "remaining">
): number {
  if (energy.limit <= 0) return 0
  return Math.max(
    0,
    Math.min(100, Math.round((energy.remaining / energy.limit) * 100))
  )
}

/** `2026-10-01` jadi "1 Oktober" — tanggalnya sudah di zona waktu pengguna. */
export function formatRefill(refillsOn: string, locale = "id-ID"): string {
  const [year, month, day] = refillsOn.split("-").map(Number)

  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
  }).format(new Date(Date.UTC(year, month - 1, day)))
}
