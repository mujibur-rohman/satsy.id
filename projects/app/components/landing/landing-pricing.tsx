import { CheckIcon } from "lucide-react"

import { SignInCta } from "@/components/landing/sign-in-cta"
import { translate, type SupportedLocale } from "@/lib/i18n"
import { energyExplainer, plansFor, type PlanCopy } from "@/lib/plans"
import { cn } from "@/lib/utils"

export function LandingPricing({ locale }: { locale: SupportedLocale }) {
  const plans = plansFor(locale)

  return (
    <section
      id="paket"
      aria-labelledby="paket-judul"
      className="border-t border-border"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-12 sm:py-16">
        <div className="flex flex-col gap-3">
          <h2 id="paket-judul" className="text-h1 text-foreground">
            {translate(locale, "Paket", "Plans")}
          </h2>
          <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
            {translate(
              locale,
              "Mulai gratis selamanya. Setiap paket dapat jatah energy bulanan yang terisi lagi tiap tanggal siklus paketmu, dan paketnya bisa diganti kapan saja.",
              "Start free forever. Every plan gets a monthly energy allowance that refills on your own cycle day, and you can change plans at any time."
            )}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <PlanSummary plan={plans.free} />
          <PlanSummary plan={plans.pro} highlighted />
          <PlanSummary plan={plans.max} />
        </div>

        <p className="max-w-[70ch] text-caption text-pretty text-muted-foreground">
          {energyExplainer(locale)}
        </p>

        <div className="flex flex-col items-start gap-3">
          <SignInCta />
          <p className="text-caption text-muted-foreground">
            {translate(
              locale,
              "Paket dipilih di langkah kedua onboarding, setelah kamu masuk.",
              "Choose your plan in the second onboarding step after signing in."
            )}
          </p>
        </div>
      </div>
    </section>
  )
}

function PlanSummary({
  plan,
  highlighted = false,
}: {
  plan: PlanCopy
  highlighted?: boolean
}) {
  return (
    <article
      className={cn(
        "flex flex-col gap-4 rounded-xl border p-6",
        highlighted ? "border-primary bg-secondary" : "border-border bg-card"
      )}
    >
      <div className="flex flex-col gap-1">
        <h3 className="text-h3 text-foreground">{plan.name}</h3>
        <p className="text-h1 text-foreground" data-numeric>
          {plan.price}
        </p>
        <p className="text-caption text-muted-foreground">{plan.priceNote}</p>
        {plan.yearly ? (
          <p className="text-caption text-muted-foreground">{plan.yearly}</p>
        ) : null}
      </div>

      <ul className="flex flex-col gap-2">
        {plan.features.map((feature) => (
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
    </article>
  )
}
