"use client"

import { EnergyMeter } from "@/components/dashboard/energy-meter"
import { EnergyPurchase } from "@/components/dashboard/energy-purchase"
import { useI18n } from "@/components/locale-provider"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from "@/components/mantine/primitives"
import { useEnergy } from "@/hooks/use-energy"

export function SettingsEnergyView() {
  const { t } = useI18n()
  const energy = useEnergy()

  if (energy.isPending) {
    return <Skeleton className="h-96 w-full max-w-3xl rounded-xl" />
  }

  if (energy.isError) {
    return (
      <p className="text-body text-destructive-text">
        {t(
          "Data energy belum bisa diambil. Muat ulang halaman ini.",
          "Energy data could not be loaded. Reload this page."
        )}
      </p>
    )
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={2} className="text-h3">
            Energy
          </CardTitle>
          <CardDescription>
            {t(
              "Lihat sisa energy bulan ini, kapan terisi lagi, dan aktivitas apa yang memakainya.",
              "See this month's energy balance, its refill date, and which activities use it."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EnergyMeter energy={energy.data} />
        </CardContent>
      </Card>
      <EnergyPurchase />
    </div>
  )
}
