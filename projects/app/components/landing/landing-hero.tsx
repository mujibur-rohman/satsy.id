import { ArrowDownRightIcon } from "lucide-react"

import { LandingAssistantDemo } from "@/components/landing/landing-assistant-demo"
import { SignInCta } from "@/components/landing/sign-in-cta"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHero({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)

  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-12 px-6 py-12 sm:py-16 lg:min-h-[680px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16 lg:py-20">
        <div className="relative z-1 flex min-w-0 flex-col items-start">
          <p className="mb-6 text-label text-primary-text">
            {t(
              "Asisten AI personal di chat kamu",
              "Your personal AI assistant in chat"
            )}
          </p>
          <h1 className="max-w-[16ch] text-[clamp(3.25rem,5vw,4.75rem)] leading-[0.98] font-bold tracking-[-0.045em] text-balance text-foreground">
            {t("Butuh apa? Chat Satsy aja", "Need something? Chat Satsy")}
          </h1>
          <p className="mt-7 max-w-[44ch] text-body-lg text-pretty text-muted-foreground sm:text-[19px]">
            {t(
              "Ceritakan lewat chat, Satsy bakal bantu dengan satset",
              "Tell Satsy in chat, and it’ll help you get things done fast."
            )}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <SignInCta />
            <a
              href="#cara-kerja"
              className="inline-flex min-h-11 items-center gap-2 text-label text-primary-text underline-offset-4 hover:underline"
            >
              {t("Lihat cara kerjanya", "See how it works")}
              <ArrowDownRightIcon className="size-4" aria-hidden="true" />
            </a>
          </div>
          <p className="mt-4 text-caption text-muted-foreground">
            {t(
              "Hubungkan Satsy dengan Whatsapp atau Telegram.",
              "Connect Satsy with Whatsapp or Telegram."
            )}
          </p>
        </div>
        <LandingAssistantDemo locale={locale} />
      </div>
    </section>
  )
}
