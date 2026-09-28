import { CalendarDaysIcon, CheckIcon, RefreshCwIcon } from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingEvents({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const days = t(
    "Sen,Sel,Rab,Kam,Jum,Sab,Min",
    "Mon,Tue,Wed,Thu,Fri,Sat,Sun"
  ).split(",")
  const agenda = [
    {
      time: "10.00",
      title: t("Review desain", "Design review"),
      detail: t("Tim produk · 30 menit", "Product team · 30 min"),
    },
    {
      time: "15.00",
      title: t("Meeting klien", "Client meeting"),
      detail: t("Dari chat Satsy · 1 jam", "From Satsy chat · 1 hour"),
    },
    {
      time: "16.30",
      title: t("Waktu fokus", "Focus time"),
      detail: t("Selesaikan proposal", "Finish the proposal"),
    },
  ]

  return (
    <section
      id="acara"
      aria-labelledby="acara-judul"
      className="scroll-mt-24 border-t border-border"
    >
      <div className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-12 px-6 py-16 md:grid-cols-2 md:gap-16">
        <div className="min-w-0 md:order-2">
          <p className="text-label text-primary-text">
            {t("03 / Acara & kalender", "03 / Events & calendar")}
          </p>
          <h2
            id="acara-judul"
            className="mt-3 text-h1 text-balance text-foreground"
          >
            {t(
              "Agenda rapi, dari chat ke kalender.",
              "An organized day, from chat to calendar."
            )}
          </h2>
          <p className="mt-4 max-w-[50ch] text-body-lg text-pretty text-muted-foreground">
            {t(
              "Buat acara, cek jadwal, dan atur ulang rencana lewat percakapan. Hubungkan Google Calendar agar agenda yang kamu pakai sehari-hari ikut tersinkron.",
              "Create events, check your schedule, and adjust your plans through conversation. Connect Google Calendar to sync the agenda you use every day."
            )}
          </p>
          <ul className="mt-8 flex flex-col gap-4">
            {[
              t(
                "Buat dan ubah acara lewat chat atau dashboard",
                "Create and edit events in chat or the dashboard"
              ),
              t("Sinkron dengan Google Calendar", "Sync with Google Calendar"),
              t(
                "Lihat agenda harian, mingguan, dan bulanan",
                "View your daily, weekly, and monthly agenda"
              ),
            ].map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 text-body text-foreground"
              >
                <CheckIcon
                  className="mt-1 size-4 shrink-0 text-primary-text"
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <figure className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-8 md:order-1">
          <figcaption className="mb-6 flex items-center gap-3 text-label text-foreground">
            <CalendarDaysIcon
              className="size-5 text-primary-text"
              aria-hidden="true"
            />
            {t("Contoh agenda hari Kamis", "Example Thursday agenda")}
          </figcaption>
          <div className="grid grid-cols-7 gap-1 border-b border-border pb-6">
            {days.map((day, index) => (
              <div
                key={day}
                className={`rounded-lg py-3 text-center text-caption ${index === 3 ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground"}`}
              >
                {day}
                <span
                  className="mx-auto mt-2 block size-1 rounded-full bg-current"
                  aria-hidden="true"
                />
              </div>
            ))}
          </div>
          <ol className="mt-6 flex flex-col gap-4">
            {agenda.map((event, index) => (
              <li
                key={event.time}
                className="grid grid-cols-[3rem_minmax(0,1fr)] items-start gap-3"
              >
                <span
                  data-numeric
                  className="pt-3 text-caption text-muted-foreground"
                >
                  {event.time}
                </span>
                <div
                  className={`rounded-xl px-4 py-3 ${index === 1 ? "bg-secondary" : "bg-background"}`}
                >
                  <p className="text-label text-foreground">{event.title}</p>
                  <p className="mt-1 text-caption text-muted-foreground">
                    {event.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 flex items-center gap-2 border-t border-border pt-5 text-caption text-success-text">
            <RefreshCwIcon className="size-4 shrink-0" aria-hidden="true" />
            {t(
              "Terhubung dengan Google Calendar",
              "Connected to Google Calendar"
            )}
          </p>
        </figure>
      </div>
    </section>
  )
}
