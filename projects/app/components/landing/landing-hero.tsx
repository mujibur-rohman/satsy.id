import { ArrowDownRightIcon } from "lucide-react"

import { LandingAssistantDemo } from "@/components/landing/landing-assistant-demo"
import { SignInCta } from "@/components/landing/sign-in-cta"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHero({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)

  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-12 px-6 py-12 sm:py-16 lg:min-h-[680px] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-16 lg:py-20">
        <div className="relative z-1 flex min-w-0 flex-col items-start">
          <p className="mb-6 text-label text-primary-text">
            {t(
              "Asisten AI personal di chat kamu",
              "Your personal AI assistant in chat"
            )}
          </p>
          <h1 className="max-w-[11ch] text-[clamp(3.25rem,6.3vw,5.75rem)] leading-[0.98] tracking-[-0.045em] text-balance text-foreground">
            {t("Titip saja ke Satsy.", "Hand it over to Satsy.")}
          </h1>
          <p className="mt-7 max-w-[44ch] text-body-lg text-pretty text-muted-foreground sm:text-[19px]">
            {t(
              "Pengingat, keuangan, acara, tugas, file, dan catatan. Ceritakan lewat chat, Satsy bantu mengaturnya.",
              "Reminders, finances, events, tasks, files, and notes. Tell Satsy in chat and get help keeping it all organized."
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
              "Mulai gratis lewat Telegram. Tanpa aplikasi baru.",
              "Start free on Telegram. No new app to install."
            )}
          </p>
          <nav
            aria-label={t("Jelajahi fitur Satsy", "Explore Satsy features")}
            className="mt-8 border-t border-border pt-4"
          >
            <ul className="flex flex-wrap gap-x-4">
              {[
                ["pengingat", t("Pengingat", "Reminders")],
                ["keuangan", t("Keuangan", "Finances")],
                ["acara", t("Acara", "Events")],
                ["tugas", t("Tugas", "Tasks")],
                ["file", t("File", "Files")],
                ["catatan", t("Catatan", "Notes")],
              ].map(([id, label]) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="inline-flex min-h-11 items-center text-caption text-muted-foreground underline-offset-4 hover:text-primary-text hover:underline"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <LandingAssistantDemo locale={locale} />
      </div>
    </section>
  )
}
