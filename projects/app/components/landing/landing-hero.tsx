import { ArrowDownRightIcon, CalendarDaysIcon } from "lucide-react"

import { LandingAssistantDemo } from "@/components/landing/landing-assistant-demo"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHero({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)

  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-8 px-5 py-10 sm:gap-12 sm:px-6 sm:py-16 lg:min-h-[680px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16 lg:py-20">
        <div className="relative z-1 flex min-w-0 flex-col items-start">
          <p className="mb-4 text-label text-primary-text sm:mb-6">
            {t(
              "Asisten AI personal di chat kamu",
              "Your personal AI assistant in chat"
            )}
          </p>
          <h1 className="max-w-[16ch] text-[clamp(2.5rem,10vw,3.25rem)] leading-[1.05] font-bold tracking-[-0.045em] text-balance text-foreground sm:text-[clamp(3.25rem,5vw,4.75rem)] sm:leading-[0.98]">
            {t("Butuh apa? Chat Satsy aja", "Need something? Chat Satsy")}
          </h1>
          <p className="mt-5 max-w-[44ch] text-body text-pretty text-muted-foreground sm:mt-7 sm:text-[19px]">
            {t(
              "Ceritakan lewat chat, Satsy bakal bantu dengan satset",
              "Tell Satsy in chat, and it’ll help you get things done fast."
            )}
          </p>
          <div className="mt-6 flex max-w-md items-start gap-3 rounded-xl border border-primary/30 bg-secondary/40 px-4 py-3.5 sm:mt-8">
            <CalendarDaysIcon
              className="mt-0.5 size-5 shrink-0 text-primary-text"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-foreground">
                {t("Rilis 5 Oktober 2026", "Launching October 5, 2026")}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t(
                  "Pendaftaran dibuka mulai tanggal tersebut.",
                  "Registration opens on that date."
                )}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a
              href="#fitur"
              className="hidden min-h-11 items-center gap-2 text-label text-primary-text underline-offset-4 hover:underline md:inline-flex"
            >
              {t("Jelajahi fiturnya", "Explore the features")}
              <ArrowDownRightIcon className="size-4" aria-hidden="true" />
            </a>
            <a
              href="#fitur-mobile"
              className="inline-flex min-h-11 items-center gap-2 text-label text-primary-text underline-offset-4 hover:underline md:hidden"
            >
              {t("Jelajahi fitur", "Explore features")}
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
