"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { BellRingIcon, ChevronRightIcon, ListTodoIcon } from "lucide-react"
import { useI18n } from "@/components/locale-provider"
import { Card } from "@/components/ui/card"
import { ProgressBar } from "@/components/ui/progress-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { ROUTES } from "@/lib/routes"

function SummaryLink({
  href,
  icon,
  title,
  value,
  unit,
  detail,
}: {
  href: string
  icon: ReactNode
  title: string
  value: number | null
  unit: string
  detail: string
}) {
  return (
    <Link
      href={href}
      className="flex min-h-11 items-center gap-3 rounded-xl bg-secondary/50 px-4 py-3 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-primary-text">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs text-muted-foreground">{title}</span>
        {value === null ? (
          <Skeleton className="my-1 h-5 w-24" />
        ) : (
          <span className="text-sm">
            <span className="font-semibold tabular-nums">{value}</span> {unit}
          </span>
        )}
        {value !== null && (
          <span className="truncate text-xs text-muted-foreground">
            {detail}
          </span>
        )}
      </span>
      <ChevronRightIcon
        className="size-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
    </Link>
  )
}

/**
 * One calm summary of today: progress is the big number, open reminders and
 * tasks sit below it as links to their own pages.
 *
 * - `ready`: false shows skeletons instead of numbers.
 * - `done` / `left`: items finished and still open today.
 *
 * @example
 * <TodaySummary
 *   ready
 *   done={1}
 *   left={2}
 *   reminders={{ open: 2, snoozed: 0, priority: 1 }}
 *   tasks={{ open: 2, doing: 1 }}
 * />
 */
export function TodaySummary({
  ready,
  done,
  left,
  reminders,
  tasks,
}: {
  ready: boolean
  done: number
  left: number
  reminders: { open: number; snoozed: number; priority: number }
  tasks: { open: number; doing: number }
}) {
  const { t } = useI18n()
  const total = done + left
  const progress = total ? Math.round((done / total) * 100) : 0
  const note = !total
    ? t("Belum ada agenda terjadwal hari ini.", "Nothing scheduled today.")
    : left
      ? t(
          `${left} agenda tersisa hari ini`,
          `${left} scheduled items remaining today`
        )
      : t("Semua agenda hari ini beres.", "Everything for today is done.")
  return (
    <Card className="gap-0 p-5 shadow-card sm:p-6">
      <section
        aria-label={t("Ringkasan dashboard", "Dashboard summary")}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">
                {t("Ritme hari ini", "Today's rhythm")}
              </p>
              {ready ? (
                <p className="flex items-baseline gap-2">
                  <span className="font-heading text-display leading-none tabular-nums">
                    {done}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t(`dari ${total} selesai`, `of ${total} completed`)}
                  </span>
                </p>
              ) : (
                <Skeleton className="h-11 w-32" />
              )}
            </div>
            {ready && total > 0 && (
              <span className="text-sm font-semibold text-primary-text tabular-nums">
                {progress}%
              </span>
            )}
          </div>
          <ProgressBar
            value={ready ? progress : 0}
            showPercentage={false}
            aria-label={t("Progres hari ini", "Today's progress")}
          />
          <p className="text-xs text-muted-foreground">
            {ready ? note : t("Menyiapkan ringkasan…", "Preparing summary…")}
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <SummaryLink
            href={ROUTES.reminders}
            icon={<BellRingIcon className="size-4" />}
            title={t("Pengingat belum selesai", "Open reminders")}
            value={ready ? reminders.open : null}
            unit={t("pengingat", "reminders")}
            detail={t(
              `${reminders.snoozed} ditunda · ${reminders.priority} prioritas tinggi`,
              `${reminders.snoozed} snoozed · ${reminders.priority} high priority`
            )}
          />
          <SummaryLink
            href={ROUTES.tasks}
            icon={<ListTodoIcon className="size-4" />}
            title={t("Pekerjaan aktif", "Active work")}
            value={ready ? tasks.open : null}
            unit={t("tugas belum selesai", "unfinished tasks")}
            detail={t(
              `${tasks.doing} sedang dikerjakan`,
              `${tasks.doing} in progress`
            )}
          />
        </div>
      </section>
    </Card>
  )
}
