import { Mascot } from "@/components/mascot"
import { SignInCta } from "@/components/landing/sign-in-cta"
import { LandingReveal } from "@/components/landing/landing-reveal"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingCta({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <section
      aria-label={t("Yuk, mulai bareng Satsy", "Let's get started with Satsy")}
      className="landing-section landing-final-section"
    >
      <LandingReveal className="landing-container">
        <div className="landing-final">
          <div>
            <h2>
              {t("Kepala penuh?", "Mind full?")}
              <br />
              {t("Titip ke Satsy.", "Leave it to Satsy.")}
            </h2>
            <p>
              {t(
                "Mulai dari dashboard gratis. Tambah energy untuk chat AI; WhatsApp tersedia di paket berbayar.",
                "Start with the free dashboard. Add energy for AI chat; WhatsApp is available on paid plans."
              )}
            </p>
            <SignInCta className="landing-primary-cta" />
          </div>
          <Mascot pose="celebrating" size={220} decorative />
        </div>
      </LandingReveal>
    </section>
  )
}
