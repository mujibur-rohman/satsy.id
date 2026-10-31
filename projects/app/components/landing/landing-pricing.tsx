import { CheckIcon, ZapIcon } from "lucide-react"
import { SignInCta } from "@/components/landing/sign-in-cta"
import { LandingReveal } from "@/components/landing/landing-reveal"
import { translate, type SupportedLocale } from "@/lib/i18n"
import { energyExplainer, plansFor } from "@/lib/plans"
import { cn } from "@/lib/utils"

export function LandingPricing({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const plans = plansFor(locale)
  return (
    <section
      id="paket"
      aria-label={t("Paket", "Plans")}
      className="landing-section landing-pricing-section"
    >
      <LandingReveal className="landing-container">
        <h2 className="landing-section-title">
          {t(
            "Mulai gratis. Naik kalau perlu.",
            "Start free. Grow when you need to."
          )}
        </h2>
        <p className="landing-section-intro">
          {t(
            "Semua fitur, di setiap paket. Pilih ruang yang pas buat harimu.",
            "Every feature, in every plan. Pick the room your day needs."
          )}
        </p>
        <div className="landing-plans">
          {[plans.free, plans.small, plans.pro, plans.max].map((plan) => (
            <article
              key={plan.tier}
              className={cn(
                "landing-plan",
                plan.tier === "pro" && "landing-plan-featured"
              )}
            >
              <div className="landing-plan-name">
                <h3>{plan.name}</h3>
                {plan.tier === "pro" && (
                  <ZapIcon size={20} aria-hidden="true" />
                )}
              </div>
              <p className="landing-plan-price" data-numeric>
                {plan.price}
              </p>
              <p className="landing-plan-note">{plan.priceNote}</p>
              <SignInCta
                variant={plan.tier === "pro" ? "filled" : "outlined"}
                guestLabel={
                  plan.tier === "free"
                    ? t("Mulai gratis", "Start free")
                    : t("Mulai sekarang", "Get started")
                }
                className="w-full"
              />
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <CheckIcon size={16} aria-hidden="true" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              {plan.yearly && (
                <p className="landing-plan-yearly">
                  {plan.yearly.replace(" — ", " · ")}
                </p>
              )}
            </article>
          ))}
        </div>
        <p className="landing-energy">
          <ZapIcon size={17} aria-hidden="true" />
          <span>
            {energyExplainer(locale)}{" "}
            {t(
              "Jatah terisi ulang tiap bulan sesuai tanggal siklus paketmu.",
              "Your allowance refills monthly on your plan's cycle day."
            )}
          </span>
        </p>
      </LandingReveal>
    </section>
  )
}
