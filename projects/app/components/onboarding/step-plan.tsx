"use client"

import { CheckIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useChoosePlan } from "@/hooks/use-onboarding"
import { useI18n } from "@/components/locale-provider"
import { plansFor } from "@/lib/plans"
import { cn } from "@/lib/utils"
import { OnboardingShell } from "./onboarding-shell"

/**
 * F01 §4.3. Trial tidak meminta pembayaran di muka dan tidak berubah jadi
 * langganan dengan sendirinya — jadi layar ini tidak pernah menampilkan form
 * pembayaran.
 */
export function StepPlan({ trialAvailable }: { trialAvailable: boolean }) {
  const { locale, t } = useI18n()
  const plans = plansFor(locale)
  const choose = useChoosePlan()

  return (
    <OnboardingShell
      step="plan"
      title={t("Mulai ringan, atau sekalian penuh?", "Start simple, or go all in?")}
      description={t(
        "Pilih ruang yang pas buat harimu. Paketnya bisa diganti kapan aja.",
        "Choose the space that fits your day. You can change plans at any time."
      )}
      actions={null}
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
            action={
              trialAvailable ? (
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
              ) : (
                <div className="flex flex-col gap-2">
                  <Button className="min-h-12 w-full" disabled>
                    {t("Coba Pro 7 hari", "Try Pro for 7 days")}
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
            bukan karena butuh. Kartunya ada di sini untuk menempatkan harga
            Pro sebagai pilihan tengah — pembeliannya terjadi nanti, dari
            halaman langganan, setelah orangnya tahu batas mana yang mengganggu.
          */}
          <PlanCard
            name={plans.max.name}
            price={plans.max.price}
            priceNote={plans.max.priceNote}
            features={plans.max.features}
            action={
              <div className="flex flex-col gap-2">
                <Button
                  variant="outline"
                  className="min-h-12 w-full"
                  onClick={() => choose.mutate("free")}
                  disabled={choose.isPending}
                >
                  {t("Nanti aja", "Maybe later")}
                </Button>
                <p className="text-caption text-muted-foreground">
                  {t(
                    "Bisa diambil kapan aja dari halaman Langganan.",
                    "Available any time from the Subscription page."
                  )}
                </p>
              </div>
            }
          />
        </div>

        <p className="text-caption text-muted-foreground">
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
}: {
  name: string
  price: string
  priceNote?: string
  features: string[]
  action: React.ReactNode
  highlighted?: boolean
}) {
  return (
    <section
      className={cn(
        "flex flex-col gap-4 rounded-xl border p-6",
        highlighted ? "border-primary bg-secondary" : "border-border bg-card"
      )}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-h3 text-foreground">{name}</h2>
        <p className="text-h1 text-foreground" data-numeric>
          {price}
        </p>
        {priceNote ? (
          <p className="text-caption text-muted-foreground">{priceNote}</p>
        ) : null}
      </div>

      <ul className="flex flex-1 flex-col gap-2">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-label">
            <CheckIcon
              className={cn(
                "mt-1 size-4 shrink-0",
                highlighted ? "text-primary-text" : "text-muted-foreground"
              )}
              aria-hidden="true"
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      {action}
    </section>
  )
}
