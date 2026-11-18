"use client"

import { BatteryLowIcon, ZapIcon, ZapOffIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Badge, ProgressBarBase } from "@/components/mantine/primitives"
import type { EnergySummary, StorageSummary } from "@/lib/api/types"
import { energyLevel, energyPercent, formatRefill } from "@/lib/energy"
import { formatBytes } from "@/lib/format"
import { cn } from "cn"

/** Warna bar mengikuti status, tapi status selalu juga ditulis — bukan cuma warna. */
export const ENERGY_INDICATOR = {
  ok: "primary",
  low: "warning",
  empty: "error",
} as const

/**
 * Energy bulan ini (F11 §2). Angka sisa adalah satu-satunya elemen besar di
 * halaman pengaturan Energy; sisanya sengaja tenang.
 */
export function EnergyMeter({ energy }: { energy: EnergySummary }) {
  const { locale, t } = useI18n()
  const level = energyLevel(energy)
  const refill = formatRefill(energy.refillsOn, locale)

  return (
    <div className="flex flex-col gap-8">
      <section
        aria-label={t("Energy bulan ini", "Energy this month")}
        className="flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <p className="flex items-baseline gap-2">
            <span className="font-heading text-display text-foreground tabular-nums">
              {energy.remaining}
            </span>
            <span className="text-body text-muted-foreground tabular-nums">
              {t(
                `dari ${energy.limit} energy tersisa`,
                `of ${energy.limit} energy left`
              )}
            </span>
          </p>
          <EnergyBadge level={level} />
        </div>

        <ProgressBarBase
          value={energyPercent(energy)}
          color={ENERGY_INDICATOR[level]}
          aria-label={t(
            `Sisa energy ${energy.remaining} dari ${energy.limit}`,
            `${energy.remaining} of ${energy.limit} energy left`
          )}
        />

        <p className="text-caption text-muted-foreground">
          {energy.tier === "free"
            ? t(
                `Paket Gratis mendapat 0 energy bulanan. Beli energy tambahan atau berlangganan untuk memakai asisten AI. Dashboard dan pengingat tetap tersedia.${energy.purchased > 0 ? ` Energy tambahan berlaku sampai ${refill}.` : ""}`,
                `Free includes 0 monthly energy. Top up or subscribe to use the AI assistant. Dashboard access and reminders stay available.${energy.purchased > 0 ? ` Purchased energy lasts until ${refill}.` : ""}`
              )
            : level === "empty"
              ? t(
                  `Satsy berhenti membalas sampai ${refill}. Pengingat tetap berbunyi, dan pesanmu tetap tersimpan.`,
                  `Satsy stops replying until ${refill}. Reminders still go off, and your messages are still saved.`
                )
              : t(
                  `${energy.spent} terpakai bulan ini. Terisi penuh lagi ${refill}.`,
                  `${energy.spent} used this month. Refills on ${refill}.`
                )}
        </p>
        {energy.purchased > 0 ? (
          <p className="text-caption text-muted-foreground">
            {t(
              `Termasuk ${energy.purchased} energy tambahan yang dibeli.`,
              `Includes ${energy.purchased} purchased energy.`
            )}
          </p>
        ) : null}
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <CostList
          spends
          title={t("Pakai 1 energy", "Costs 1 energy")}
          items={[
            t("Chat", "A chat"),
            t("Voice note yang didengar", "A voice note Satsy listens to"),
            t(
              "Foto atau dokumen yang dibaca",
              "A photo or document Satsy reads"
            ),
          ]}
        />
        <CostList
          title={t("Tanpa energy", "No energy needed")}
          items={[
            t("Pengingat yang berbunyi", "Reminders going off"),
            t("Tombol selesai dan tunda", "Done and snooze buttons"),
            t(
              "Semua yang kamu atur di dashboard",
              "Anything you do in the dashboard"
            ),
          ]}
        />
      </div>
    </div>
  )
}

function EnergyBadge({ level }: { level: ReturnType<typeof energyLevel> }) {
  const { t } = useI18n()

  if (level === "ok") return null

  return level === "low" ? (
    <Badge className="h-7 bg-warning-tint px-3 text-warning-text">
      <BatteryLowIcon aria-hidden="true" />
      {t("Hampir habis", "Running low")}
    </Badge>
  ) : (
    <Badge className="h-7 bg-destructive-tint px-3 text-destructive-text">
      <ZapOffIcon aria-hidden="true" />
      {t("Habis", "Empty")}
    </Badge>
  )
}

function CostList({
  title,
  items,
  spends = false,
}: {
  title: string
  items: string[]
  spends?: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-label text-foreground">{title}</h3>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li
            key={item}
            className="flex items-start gap-2 text-caption text-muted-foreground"
          >
            <ZapIcon
              aria-hidden="true"
              className={cn(
                "mt-0.5 size-3.5 shrink-0",
                spends ? "text-primary-text" : "text-muted-foreground"
              )}
            />
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function StorageMeter({ storage }: { storage: StorageSummary }) {
  const { t } = useI18n()
  const percent =
    storage.limitBytes > 0
      ? Math.min(
          100,
          Math.round((storage.usedBytes / storage.limitBytes) * 100)
        )
      : 0
  const used = storage.usedBytes > 0 ? formatBytes(storage.usedBytes) : "0 MB"
  const value = t(
    `${used} dari ${formatBytes(storage.limitBytes)}`,
    `${used} of ${formatBytes(storage.limitBytes)}`
  )

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-label text-foreground">
          {t("Penyimpanan file", "File storage")}
        </h3>
        <span className="text-caption text-muted-foreground tabular-nums">
          {value}
        </span>
      </div>
      <ProgressBarBase
        value={percent}
        color={percent >= 100 ? ENERGY_INDICATOR.empty : ENERGY_INDICATOR.ok}
        aria-label={t(`Penyimpanan file, ${value}`, `File storage, ${value}`)}
      />
      <p className="text-caption text-muted-foreground">
        {t(
          "Voice note, foto, dan dokumen yang kamu kirim atau unggah.",
          "Voice notes, photos, and documents you send or upload."
        )}
      </p>
    </section>
  )
}
