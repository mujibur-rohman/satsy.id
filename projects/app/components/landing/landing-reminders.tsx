import {
  BellRingIcon,
  CalendarDaysIcon,
  NotebookPenIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"

import { LandingChatPreview } from "@/components/landing/landing-chat-preview"
import { translate, type SupportedLocale } from "@/lib/i18n"

/** Pilar pertama: hal yang Satsy ingat dan kabarkan balik lewat chat. */
export function LandingReminders({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const items: { icon: LucideIcon; title: string; body: string }[] = [
    {
      icon: BellRingIcon,
      title: t("Pengingat", "Reminders"),
      body: t(
        "Sekali, berulang, atau ditunda pas lagi sibuk.",
        "One-time, recurring, or snoozed when you're busy."
      ),
    },
    {
      icon: CalendarDaysIcon,
      title: t("Jadwal", "Schedule"),
      body: t(
        "Simpan acara dan cek agenda harian dari chat.",
        "Save events and check your day from chat."
      ),
    },
    {
      icon: NotebookPenIcon,
      title: t("Catatan", "Notes"),
      body: t(
        "Dicari lagi pakai bahasa kamu sendiri.",
        "Found again in your own words."
      ),
    },
    {
      icon: UsersIcon,
      title: t("Kontak", "Contacts"),
      body: t(
        "Nomor dan email, siap saat ditanya.",
        "Numbers and emails, ready when you ask."
      ),
    },
  ]

  return (
    <section
      id="pengingat"
      aria-labelledby="pengingat-judul"
      className="scroll-mt-24 border-t border-border bg-secondary/20"
    >
      <div className="mx-auto grid w-full max-w-5xl gap-12 px-6 py-16 md:grid-cols-2 md:items-center md:gap-16">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <p className="text-label text-primary-text">
              {t("Pengingat & jadwal", "Reminders & schedule")}
            </p>
            <h2
              id="pengingat-judul"
              className="text-h1 text-balance text-foreground"
            >
              {t("Yang penting nggak kelewat.", "Never miss what matters.")}
            </h2>
            <p className="max-w-[50ch] text-body-lg text-pretty text-muted-foreground">
              {t(
                "Bilang apa dan kapan. Satsy mencatatnya jadi pengingat, tugas, atau acara, lalu mengabari kamu di chat yang sama.",
                "Say what and when. Satsy turns it into a reminder, task, or event, then follows up in the same chat."
              )}
            </p>
          </div>

          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {items.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3">
                <Icon
                  className="mt-1 size-5 shrink-0 text-primary-text"
                  aria-hidden="true"
                />
                <div className="flex flex-col">
                  <h3 className="text-h3 text-foreground">{title}</h3>
                  <p className="text-body text-pretty text-muted-foreground">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <LandingChatPreview locale={locale} />
      </div>
    </section>
  )
}
