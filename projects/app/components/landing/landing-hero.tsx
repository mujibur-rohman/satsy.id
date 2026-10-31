import Image from "next/image"
import {
  ArrowDownRightIcon,
  MessageCircleIcon,
  SparklesIcon,
} from "lucide-react"
import { Mascot } from "@/components/mascot"
import { LandingReveal } from "@/components/landing/landing-reveal"
import { SignInCta } from "@/components/landing/sign-in-cta"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHero({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <section className="landing-hero">
      <div className="landing-container landing-hero-grid">
        <LandingReveal className="landing-hero-copy">
          <p className="landing-eyebrow">
            <MessageCircleIcon size={17} aria-hidden="true" />
            {t(
              "Asisten pribadi, lewat chat.",
              "Your own assistant. Just a chat away."
            )}
          </p>
          <h1 className="landing-display">
            {t("Banyak urusan?", "A lot on your mind?")}
            <br />
            <span className="landing-highlight">
              {t("Chat-in aja.", "Just chat it.")}
            </span>
          </h1>
          <p className="landing-hero-description">
            {t(
              "Dari ingetin tagihan sampai nyatet pengeluaran. Kirim pesan, biar Satsy yang urus.",
              "From bill reminders to tracking expenses. Send a message and let Satsy handle it."
            )}
          </p>
          <div className="landing-hero-actions">
            <SignInCta className="landing-primary-cta" />
            <a href="#fitur" className="landing-text-link">
              {t("Lihat Fitur Satsy", "See Satsy Features")}
              <ArrowDownRightIcon size={18} aria-hidden="true" />
            </a>
          </div>
        </LandingReveal>
        <LandingReveal className="landing-hero-visual" delay={0.12}>
          <div className="landing-chat-orbit" aria-hidden="true" />
          <SparklesIcon
            className="landing-hero-spark"
            size={42}
            strokeWidth={1.4}
            aria-hidden="true"
          />
          <div className="landing-phone">
            <div className="landing-phone-status" aria-hidden="true">
              <span>9:41</span>
              <span>● ▰</span>
            </div>
            <div className="landing-phone-screen">
              <Image
                src="/landing/whatsapp-light.webp"
                alt={t(
                  "Contoh chat WhatsApp: Satsy memasang pengingat bayar listrik besok pukul 09.00 dan mencatat pengeluaran kopi Rp25.000.",
                  "WhatsApp example: Satsy sets a bill reminder for tomorrow at 9 AM and records a Rp25,000 coffee expense."
                )}
                width={1024}
                height={1280}
                priority
                sizes="(max-width: 640px) 280px, 330px"
                className="landing-chat-light"
              />
              <Image
                src="/landing/whatsapp-dark.webp"
                loading="eager"
                alt={t(
                  "Contoh chat WhatsApp Satsy dalam mode gelap: pengingat tagihan dan catatan pengeluaran.",
                  "Satsy's WhatsApp example in dark mode: a bill reminder and expense tracking."
                )}
                width={1024}
                height={1280}
                sizes="(max-width: 640px) 280px, 330px"
                className="landing-chat-dark"
              />
            </div>
            <div className="landing-phone-home" aria-hidden="true" />
          </div>
          <div className="landing-hero-mascot">
            <Mascot pose="chatting" size={188} priority decorative />
          </div>
        </LandingReveal>
      </div>
      <div className="landing-container landing-platform-note">
        <span>
          {t(
            "Pikiran lebih lega. Harimu lebih satset.",
            "A clearer mind. A lighter day."
          )}
        </span>
        <span>
          WhatsApp & Telegram <span aria-hidden="true">↗</span>
        </span>
      </div>
    </section>
  )
}
