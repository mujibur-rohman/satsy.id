import { CalendarClockIcon } from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { LandingChatExample } from "@/components/landing/landing-chat-example"
import { LandingDashboardFrame } from "@/components/landing/landing-dashboard-frame"

type PreviewTask = {
  title: string
  priority: string
  urgent?: boolean
  tag?: string
  meta: string
  fresh?: boolean
  done?: boolean
}

/**
 * Tiruan ringkas papan tugas di dashboard, bukan tangkapan layar. Ditulis
 * sebagai markup supaya ikut tema gelap, ikut bahasa, dan terbaca screen reader.
 */
export function LandingTaskBoardPreview({
  locale,
}: {
  locale: SupportedLocale
}) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const columns: { title: string; tasks: PreviewTask[] }[] = [
    {
      title: t("Belum dimulai", "Not started"),
      tasks: [
        {
          title: t("Revisi logo klien", "Revise client logo"),
          priority: t("Tinggi", "High"),
          tag: t("desain", "design"),
          meta: t("Jum, 17.00", "Fri, 5:00 PM"),
          fresh: true,
        },
        {
          title: t("Bayar tagihan internet", "Pay the internet bill"),
          priority: "Normal",
          meta: t("Tgl 5", "On the 5th"),
        },
      ],
    },
    {
      title: t("Dikerjakan", "In progress"),
      tasks: [
        {
          title: t("Proposal proyek Q4", "Q4 project proposal"),
          priority: t("Mendesak", "Urgent"),
          urgent: true,
          tag: t("kerja", "work"),
          meta: t("Besok, 10.00", "Tomorrow, 10:00 AM"),
        },
      ],
    },
    {
      title: t("Selesai", "Done"),
      tasks: [
        {
          title: t("Kirim invoice Agustus", "Send August invoice"),
          priority: "Normal",
          meta: t("Selesai · Sen", "Completed · Mon"),
          done: true,
        },
      ],
    },
  ]

  return (
    <div>
      <LandingChatExample
        locale={locale}
        message={t(
          "Tugas baru: revisi logo klien, deadline Jumat jam 5",
          "New task: revise client logo, due Friday at 5"
        )}
        reply={t(
          "Siap, aku tambahkan ke tugas dengan tenggat Jumat pukul 17.00.",
          "Added to your tasks with a Friday 5 PM deadline."
        )}
        outcome={t("Tugas muncul di papan", "Task appears on the board")}
        followUp={{
          label: t("Saat mengecek pekerjaan", "When checking your work"),
          message: t("Deadline terdekat apa?", "What's due next?"),
          reply: t(
            "Proposal proyek Q4 besok pukul 10.00, lalu revisi logo klien Jumat pukul 17.00.",
            "The Q4 project proposal is due tomorrow at 10 AM, then the client logo revision Friday at 5 PM."
          ),
        }}
      />
      <LandingDashboardFrame locale={locale} feature="tasks">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-h3 text-foreground">
            {t("Papan tugas", "Task board")}
          </h3>
          <span className="text-caption text-muted-foreground">
            {t("4 tugas · 1 selesai", "4 tasks · 1 done")}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {columns.map((column) => (
            <section
              key={column.title}
              aria-label={column.title}
              className="flex flex-col gap-2 rounded-xl bg-secondary/30 p-2"
            >
              <header className="flex items-center justify-between px-1 py-1">
                <h3 className="text-label text-foreground">{column.title}</h3>
                <span
                  data-numeric
                  className="rounded-4xl bg-secondary px-2 text-caption text-muted-foreground"
                >
                  {column.tasks.length}
                </span>
              </header>
              {column.tasks.map((task) => (
                <TaskPreview key={task.title} task={task} locale={locale} />
              ))}
            </section>
          ))}
        </div>
      </LandingDashboardFrame>
    </div>
  )
}

function TaskPreview({
  task,
  locale,
}: {
  task: PreviewTask
  locale: SupportedLocale
}) {
  return (
    <article
      className={cn(
        "flex flex-col gap-2 rounded-lg border bg-card p-3",
        task.fresh ? "border-primary" : "border-border"
      )}
    >
      <div className="flex flex-wrap gap-1">
        {/* Tanpa cn: ia menganggap text-caption bentrok dengan warna text-*. */}
        <span
          className={`rounded-4xl px-2 text-caption ${
            task.urgent
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground"
          }`}
        >
          {task.priority}
        </span>
        {task.tag ? (
          <span className="rounded-4xl border border-border px-2 text-caption text-muted-foreground">
            #{task.tag}
          </span>
        ) : null}
      </div>
      <p
        className={`text-label ${
          task.done ? "text-muted-foreground line-through" : "text-foreground"
        }`}
      >
        {task.title}
      </p>
      <p className="flex items-center gap-1 text-caption text-muted-foreground">
        <CalendarClockIcon className="size-3 shrink-0" aria-hidden="true" />
        {task.meta}
      </p>
      {task.fresh ? (
        <p className="text-caption text-primary-text">
          {translate(locale, "Baru dari chat", "Just added from chat")}
        </p>
      ) : null}
    </article>
  )
}
