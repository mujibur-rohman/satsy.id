import {
  CalendarClockIcon,
  Columns3Icon,
  FlagIcon,
  TargetIcon,
  type LucideIcon,
} from "lucide-react"

import { LandingTaskBoardPreview } from "@/components/landing/landing-task-board-preview"
import { translate, type SupportedLocale } from "@/lib/i18n"

/** Pilar kedua: tugas dikirim lewat chat, dikelola di papan dashboard. */
export function LandingTasks({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const items: { icon: LucideIcon; title: string; body: string }[] = [
    {
      icon: Columns3Icon,
      title: t("Papan Kanban", "Kanban board"),
      body: t(
        "Geser tugas dari belum dimulai sampai selesai.",
        "Drag tasks from not started to done."
      ),
    },
    {
      icon: FlagIcon,
      title: t("Prioritas & tag", "Priorities & tags"),
      body: t(
        "Tandai yang mendesak, kelompokkan pakai tag.",
        "Flag what's urgent and group work with tags."
      ),
    },
    {
      icon: CalendarClockIcon,
      title: t("Tenggat", "Deadlines"),
      body: t(
        "Urutkan dari tenggat terdekat atau prioritas tertinggi.",
        "Sort by nearest deadline or highest priority."
      ),
    },
    {
      icon: TargetIcon,
      title: t("Fokus minggu ini", "Weekly focus"),
      body: t(
        "Lihat berapa tugas yang sudah beres minggu ini.",
        "See how many tasks you finished this week."
      ),
    },
  ]

  return (
    <section
      id="tugas"
      aria-labelledby="tugas-judul"
      className="scroll-mt-24 border-t border-border"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-16">
        <div className="flex flex-col gap-8">
          <div className="flex max-w-2xl flex-col gap-3">
            <p className="text-label text-primary-text">
              {t("04 / Manajemen tugas", "04 / Task management")}
            </p>
            <h2
              id="tugas-judul"
              className="text-h1 text-balance text-foreground"
            >
              {t(
                "Kerjaan numpuk? Satsy yang susun.",
                "A lot on your plate? Satsy keeps it in order."
              )}
            </h2>
            <p className="max-w-[50ch] text-body-lg text-pretty text-muted-foreground">
              {t(
                "Kirim tugas lewat chat, lalu kelola semuanya di papan tugas dashboard. Tugas juga bisa ditambah langsung dari papan.",
                "Send tasks in chat, then manage them all on the dashboard task board. You can also add tasks right on the board."
              )}
            </p>
          </div>

          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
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

        <LandingTaskBoardPreview locale={locale} />
      </div>
    </section>
  )
}
