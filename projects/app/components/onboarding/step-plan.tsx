"use client"

import { CheckIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useChoosePlan } from "@/hooks/use-onboarding"
import { cn } from "@/lib/utils"
import { OnboardingShell } from "./onboarding-shell"

const FREE_FEATURES = [
  "Telegram saja",
  "20 capture per bulan",
  "10 pengingat aktif",
  "Brief 3× seminggu",
  "Memori 30 hari",
  "Tanpa lampiran",
]

const PRO_FEATURES = [
  "Telegram dan WhatsApp",
  "Capture tanpa batas",
  "Pengingat tanpa batas",
  "Proaktif penuh",
  "Memori permanen",
  "Lampiran 2 GB",
]

/**
 * F01 §4.3. Trial tidak meminta pembayaran di muka dan tidak berubah jadi
 * langganan dengan sendirinya — jadi layar ini tidak pernah menampilkan form
 * pembayaran.
 */
export function StepPlan({ trialAvailable }: { trialAvailable: boolean }) {
  const choose = useChoosePlan()

  return (
    <OnboardingShell
      step="plan"
      title="Mau mulai dari mana?"
      description="Bisa pindah paket kapan aja."
      actions={null}
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <PlanCard
            name="Gratis"
            price="Rp0"
            features={FREE_FEATURES}
            action={
              <Button
                variant="outline"
                className="w-full"
                onClick={() => choose.mutate("free")}
                disabled={choose.isPending}
              >
                {choose.isPending && choose.variables === "free" ? (
                  <Spinner data-icon="inline-start" />
                ) : null}
                Mulai gratis
              </Button>
            }
          />

          <PlanCard
            highlighted
            name="Pro"
            price="Rp29.000"
            priceNote="per bulan, setelah 7 hari pertama"
            features={PRO_FEATURES}
            action={
              trialAvailable ? (
                <Button
                  className="w-full"
                  onClick={() => choose.mutate("trial")}
                  disabled={choose.isPending}
                >
                  {choose.isPending && choose.variables === "trial" ? (
                    <Spinner data-icon="inline-start" />
                  ) : null}
                  Coba 7 hari
                </Button>
              ) : (
                <div className="flex flex-col gap-2">
                  <Button className="w-full" disabled>
                    Coba 7 hari
                  </Button>
                  <p className="text-caption text-muted-foreground">
                    Trial 7 hari sudah pernah dipakai di akun ini.
                  </p>
                </div>
              )
            }
          />
        </div>

        <p className="text-caption text-faint-foreground">
          Nggak perlu masukin pembayaran sekarang.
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
        "flex flex-col gap-4 rounded-xl border p-4",
        highlighted ? "border-primary bg-secondary" : "border-border bg-card"
      )}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-h3 text-foreground">{name}</h2>
        <p className="text-h2 text-foreground" data-numeric>
          {price}
        </p>
        {priceNote ? (
          <p className="text-caption text-muted-foreground">{priceNote}</p>
        ) : null}
      </div>

      <ul className="flex flex-1 flex-col gap-2">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-body">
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
