import { CheckIcon } from "lucide-react"

import { SignInCta } from "@/components/landing/sign-in-cta"
import { FREE_PLAN, PRO_PLAN, type PlanCopy } from "@/lib/plans"
import { cn } from "@/lib/utils"

export function LandingPricing() {
  return (
    <section
      id="paket"
      aria-labelledby="paket-judul"
      className="border-t border-border"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-12 sm:py-16">
        <div className="flex flex-col gap-3">
          <h2 id="paket-judul" className="text-h1 text-foreground">
            Paket
          </h2>
          <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
            Mulai gratis selamanya, atau coba Pro tujuh hari tanpa pembayaran di
            awal. Paketnya bisa diganti kapan saja.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <PlanSummary plan={FREE_PLAN} />
          <PlanSummary plan={PRO_PLAN} highlighted />
        </div>

        <div className="flex flex-col items-start gap-3">
          <SignInCta />
          <p className="text-caption text-muted-foreground">
            Paket dipilih di langkah kedua onboarding, setelah kamu masuk.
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
