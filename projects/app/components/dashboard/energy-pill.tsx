"use client"

import Link from "@/components/app-link"
import { usePathname } from "next/navigation"
import { ZapIcon } from "lucide-react"

import { ENERGY_INDICATOR } from "@/components/dashboard/energy-meter"
import { useWorkspaceNavigation } from "./workspace-navigation"
import { useI18n } from "@/components/locale-provider"
import { ProgressBarBase, Skeleton } from "@/components/mantine/primitives"
import { useEnergy } from "@/hooks/use-energy"
import { energyLevel, energyPercent, formatRefill } from "@/lib/energy"
import { ROUTES } from "@/lib/routes"
import { cn } from "cn"

/**
 * Sisa energy di sidebar, supaya "kok Satsy nggak bales?" terjawab sebelum
 * ditanyakan. Mengarah ke pengaturan Energy, tempat rinciannya.
 */
export function EnergyPill() {
  const { locale, t } = useI18n()
  const pathname = usePathname()
  const { setOpenMobile } = useWorkspaceNavigation()
  const { data: energy, isPending, isError } = useEnergy()

  if (isError) return null

  if (isPending) {
    return <Skeleton className="mx-2 mb-2 h-16 rounded-xl" />
  }

  const level = energyLevel(energy)
  const refill = formatRefill(energy.refillsOn, locale)

  return (
    <Link
      href={ROUTES.settingsEnergy}
      onClick={() => setOpenMobile(false)}
      aria-current={pathname === ROUTES.settingsEnergy ? "page" : undefined}
      className="mx-2 mb-2 flex min-h-11 flex-col gap-2 rounded-xl border border-sidebar-border px-3 py-2.5 transition-colors duration-200 outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-label text-sidebar-foreground">
          <ZapIcon aria-hidden="true" className="size-4 text-primary-text" />
          Energy
        </span>
        <span className="text-caption text-muted-foreground tabular-nums">
          <span className="sr-only">{t("Sisa ", "Left: ")}</span>
          {energy.remaining}/{energy.limit}
        </span>
      </span>
      <ProgressBarBase
        value={energyPercent(energy)}
        color={ENERGY_INDICATOR[level]}
        aria-hidden="true"
      />
      {level === "ok" ? null : (
        <span
          className={cn(
            "text-caption",
            level === "low" ? "text-warning-text" : "text-destructive-text"
          )}
        >
          {energy.tier === "free"
            ? t(
                "0 energy bulanan · isi ulang atau berlangganan",
                "0 monthly energy · top up or subscribe"
              )
            : level === "low"
              ? t(
                  `Hampir habis · terisi ${refill}`,
                  `Running low · refills ${refill}`
                )
              : t(`Habis · terisi ${refill}`, `Empty · refills ${refill}`)}
        </span>
      )}
    </Link>
  )
}
