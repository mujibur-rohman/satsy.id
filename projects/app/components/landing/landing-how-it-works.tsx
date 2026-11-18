import {
  ArrowUpRightIcon,
  LinkIcon,
  MessageCircleIcon,
  UserRoundIcon,
} from "lucide-react"
import { LandingReveal } from "@/components/landing/landing-reveal"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHowItWorks({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const steps = [
    {
      icon: UserRoundIcon,
      title: t("Kenalan dulu", "Say hello"),
      body: t("Daftar pakai akun Google.", "Sign up with your Google account."),
    },
    {
      icon: LinkIcon,
      title: t("Sambungkan chat", "Connect your chat"),
      body: t(
        "Pengingat Telegram gratis. Chat AI memakai energy; WhatsApp mulai Small.",
        "Telegram reminders are free. AI chat uses energy; WhatsApp starts with Small."
      ),
    },
    {
      icon: MessageCircleIcon,
      title: t("Tinggal cerita", "Make yourself at home"),
      body: t(
        "Ketik, kirim voice note, atau titip file.",
        "Type, send a voice note, or share a file."
      ),
    },
  ]
  return (
    <section
      id="cara-kerja"
      aria-labelledby="cara-kerja-title"
      className="landing-section"
    >
      <LandingReveal className="landing-container">
        <h2 id="cara-kerja-title" className="landing-section-title">
          {t("Dari satu pesan jadi tindakan", "One message. Things get done.")}
        </h2>
        <p className="landing-section-intro">
          {t(
            "Nggak perlu aplikasi baru. Nggak perlu ribet.",
            "No extra app. No extra hassle."
          )}
        </p>
        <ol className="landing-steps">
          {steps.map(({ icon: Icon, title, body }, index) => (
            <li key={title}>
              <div className="landing-step-top">
                <span className="landing-step-number">0{index + 1}</span>
                <Icon size={24} strokeWidth={1.5} aria-hidden="true" />
                {index < 2 && (
                  <ArrowUpRightIcon
                    className="landing-step-arrow"
                    size={23}
                    aria-hidden="true"
                  />
                )}
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </LandingReveal>
    </section>
  )
}
