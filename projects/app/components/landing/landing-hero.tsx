import { BellRingIcon } from "lucide-react"

import { Mascot } from "@/components/mascot"
import { PhonePreview } from "@/components/landing/phone-preview"
import { SignInCta } from "@/components/landing/sign-in-cta"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHero({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)

  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-12 sm:py-16">
      <div className="grid items-center gap-12 md:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col items-start gap-6">
          {/* Eyebrow ikut di dalam h1 supaya kata kunci utamanya terbaca
              mesin pencari, tanpa mengubah tampilan. */}
          <h1 className="flex flex-col gap-6">
            <span className="text-label text-primary-text">
              {t(
                "Asisten pribadi AI di WhatsApp dan Telegram",
                "Your AI personal assistant on WhatsApp and Telegram"
              )}
            </span>
            <span className="text-display text-balance text-foreground">
              {t(
                "Butuh apa? Chat Satsy aja.",
                "Need something? Just ask Satsy."
              )}
            </span>
          </h1>

          <p className="max-w-[48ch] text-body-lg text-pretty text-muted-foreground">
            {t(
              "Titip pengingat, atur tugas, simpan file dan foto, lalu minta lagi kapan pun. Semua lewat chat yang biasa kamu pakai.",
              "Hand off reminders, manage tasks, save files and photos, and ask for them whenever you need. All in the chat app you already use."
            )}
          </p>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <SignInCta />
            <a
              href="#pengingat"
              className="inline-flex min-h-11 items-center px-1 text-label text-primary-text underline-offset-4 hover:underline"
            >
              {t("Lihat contohnya", "See it in action")}
            </a>
          </div>

          <p className="text-caption text-muted-foreground">
            {t(
              "Gratis buat mulai. Tanpa aplikasi baru.",
              "Free to start. No new app needed."
            )}
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-64 md:max-w-72">
          <PhonePreview
            mockup="photos"
            preload
            alt={t(
              "Contoh chat: minta foto liburan di Bali, lalu Satsy mengirim fotonya dan menyimpannya ke folder Liburan.",
              "Example chat in Indonesian: ask for a Bali holiday photo, and Satsy sends it and files it in a holiday folder."
            )}
            caption={t(
              "Ilustrasi percakapan dengan Satsy",
              "Illustrative conversation, shown in Indonesian"
            )}
          />

          <ReminderNotice locale={locale} />

          <Mascot
            pose="waving"
            size={128}
            decorative
            priority
            className="absolute bottom-12 -left-8 h-32 w-auto mascot-enter sm:-left-20"
          />
        </div>
      </div>
    </section>
  )
}

/**
 * Pengingat yang "masuk" di atas mockup: satu gambar menyampaikan dua hal yang
 * dijual Satsy — pengingat dan simpan file. Ditulis sebagai markup supaya ikut
 * tema gelap dan terbaca screen reader.
 */
function ReminderNotice({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)

  return (
    <div className="absolute -top-6 -right-4 flex w-60 items-start gap-3 rounded-xl border border-border bg-card p-3 shadow-modal sm:-right-16">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-4xl bg-success-tint">
        <BellRingIcon className="size-4 text-success-text" aria-hidden="true" />
      </span>
      <p className="flex flex-col">
        <span className="text-caption text-muted-foreground">
          {t("Pengingat dari Satsy", "Reminder from Satsy")}
        </span>
        <span className="text-label text-foreground">
          {t("Meeting klien, 15.00", "Client meeting, 3:00 PM")}
        </span>
        <span className="text-caption text-muted-foreground">
          {t(
            "30 menit lagi. Link Zoom ada di chat.",
            "In 30 minutes. Zoom link is in the chat."
          )}
        </span>
      </p>
    </div>
  )
}
