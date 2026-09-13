"use client"

import Link from "next/link"
import { CheckIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useChoosePlan } from "@/hooks/use-onboarding"
import { useI18n } from "@/components/locale-provider"
import { plansFor } from "@/lib/plans"
import { checkoutRoute } from "@/lib/routes"
import { cn } from "@/lib/utils"
import { OnboardingShell } from "./onboarding-shell"

/**
 * F01 §4.3. Trial tidak meminta pembayaran di muka dan tidak berubah jadi
 * langganan dengan sendirinya — jadi layar ini tidak pernah menampilkan form
 * pembayaran. Paket berbayar dibeli di `/checkout`, yang lalu memajukan
 * langkah ini sendiri.
 */
export function StepPlan({ trialAvailable }: { trialAvailable: boolean }) {
  const { locale, t } = useI18n()
  const plans = plansFor(locale)
  const choose = useChoosePlan()

  return (
    <OnboardingShell
      step="plan"
      title={t("Mau mulai dari mana?", "Where do you want to start?")}
      description={t(
        "Pilih yang pas buat sehari-harimu. Kamu bisa diganti paket kapan aja.",
        "Choose the space that fits your day. You can change plans at any time."
      )}
      actions={null}
      planLayout
    >
      <div className="flex flex-col gap-8">
        <div className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <PlanCard
            name={plans.free.name}
            price={plans.free.price}
            priceNote={plans.free.priceNote}
            features={plans.free.features}
            action={
              <Button
                variant="outline"
                className="min-h-12 w-full"
                onClick={() => choose.mutate("free")}
                disabled={choose.isPending}
              >
                {choose.isPending && choose.variables === "free" ? (
                  <Spinner data-icon="inline-start" />
                ) : null}
                {t("Mulai gratis", "Start free")}
              </Button>
            }
          />

          <PlanCard
            highlighted
            name={plans.pro.name}
            price={plans.pro.price}
            priceNote={plans.pro.priceNote}
            features={plans.pro.features}
            popularLabel={t("Paling populer", "Most popular")}
            action={
              trialAvailable ? (
                <div className="flex flex-col gap-1">
                  <Button
                    className="min-h-12 w-full"
                    onClick={() => choose.mutate("trial")}
                    disabled={choose.isPending}
                  >
                    {choose.isPending && choose.variables === "trial" ? (
                      <Spinner data-icon="inline-start" />
                    ) : null}
                    {t("Coba Pro 7 hari", "Try Pro for 7 days")}
                  </Button>
                  <Button
                    variant="link"
                    nativeButton={false}
                    className="min-h-11 w-full"
                    render={<Link href={checkoutRoute("pro")} />}
                  >
                    {t("Langsung langganan Pro", "Subscribe to Pro now")}
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <Button
                    nativeButton={false}
                    className="min-h-12 w-full"
                    render={<Link href={checkoutRoute("pro")} />}
                  >
                    {t("Pilih Pro", "Choose Pro")}
                  </Button>
                  <p className="text-caption text-muted-foreground">
                    {t(
                      "Trial 7 hari sudah pernah dipakai di akun ini.",
                      "The 7-day trial has already been used on this account."
                    )}
                  </p>
                </div>
              )
            }
          />

          {/*
            Max tidak punya trial, dan itu disengaja (F01 §4.3): menawarkan
            masa coba di kolom termahal membuat orang memilihnya karena gratis,
            bukan karena butuh. Kartunya ada terutama untuk menempatkan harga
            Pro sebagai pilihan tengah; yang sudah yakin bisa langsung ke
            checkout.
          */}
          <PlanCard
            name={plans.max.name}
            price={plans.max.price}
            priceNote={plans.max.priceNote}
            features={plans.max.features}
            action={
              <Button
                variant="outline"
                nativeButton={false}
                className="min-h-12 w-full"
                render={<Link href={checkoutRoute("max")} />}
              >
                {t("Pilih Max", "Choose Max")}
              </Button>
            }
          />
        </div>

        <p className="border-t border-border pt-6 text-center text-caption text-muted-foreground">
          {t(
            "Coba Pro tanpa pembayaran di awal. Tidak otomatis berlangganan, dan paketnya bisa diganti kapan aja.",
            "Try Pro with no upfront payment. It won't turn into a paid subscription automatically, and you can change plans at any time."
          )}
        </p>
      </div>
    </OnboardingShell>
  )
}

function PlanCard({
  name,
  price,
  priceNote,
  features,
  action,
  highlighted = false,
  popularLabel,
}: {
  name: string
  price: string
  priceNote?: string
  features: string[]
  action: React.ReactNode
  highlighted?: boolean
  popularLabel?: string
}) {
  return (
    <section
      className={cn(
        "relative flex min-h-[500px] flex-col gap-5 rounded-xl border p-6 transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5",
        highlighted
          ? "border-2 border-primary bg-[color-mix(in_oklch,var(--card),var(--primary)_6%)] shadow-md"
          : "border-border bg-card hover:shadow-sm"
      )}
    >
      {highlighted && popularLabel ? (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-4xl bg-primary px-4 py-1 text-[11px] font-bold tracking-[0.04em] text-primary-foreground uppercase">
          {popularLabel}
        </span>
      ) : null}
      <div className="flex flex-col gap-1">
        <h2 className="text-h3 text-foreground">{name}</h2>
        <p
          className="mt-1 text-[36px] leading-none font-bold tracking-tight text-foreground"
          data-numeric
        >
          {price}
        </p>
        {priceNote ? (
          <p className="text-caption text-muted-foreground">{priceNote}</p>
        ) : null}
      </div>

      <ul className="flex flex-1 flex-col gap-4 border-t border-border/80 pt-5">
        {features.map((feature) => (
          <li
            key={feature}
            className="flex items-start gap-3 text-label leading-5"
          >
            <CheckIcon
              className={cn(
                "mt-0.5 size-4 shrink-0",
                highlighted ? "text-primary" : "text-muted-foreground"
              )}
              aria-hidden="true"
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-2">{action}</div>
    </section>
  )
}
