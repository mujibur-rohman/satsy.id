"use client"

import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  BellRingIcon,
  ListTodoIcon,
  NotebookPenIcon,
  RefreshCwIcon,
} from "lucide-react"
import { useSession } from "@/hooks/use-session"
import { useI18n } from "@/components/locale-provider"
import { loadDashboard } from "@/lib/query/dashboard"
import { queryKeys } from "@/lib/query/keys"
import type { Item } from "@/lib/api/types"
import { localInput, inputToUtc, scheduledAt } from "@/lib/agenda"
import { dayLabel } from "@/lib/event-calendar"
import { Button } from "@/components/mantine/primitives"
import { NoteEditor } from "./note-editor"
import { ReminderEditor } from "./reminder-editor"
import { TaskEditor } from "./task-editor"
import { EventEditor } from "./event-editor"
import { TodaySummary } from "./today-summary"
import { TodayAgenda, TodayOverdue, type AgendaFilter } from "./today-agenda"
import { cn } from "@/lib/utils"

const byTime = (a: Item, b: Item) =>
  (scheduledAt(a) ?? "9999").localeCompare(scheduledAt(b) ?? "9999")

/**
 * The "Hari ini" dashboard: a greeting, quick add buttons, one summary card
 * and today's agenda. Detailed views live on their own pages.
 *
 * @example
 * <TodayView />
 */
export function TodayView() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const zone = user?.timezone ?? "Asia/Jakarta"
  const [now, setNow] = useState<Date | null>(null)
  const [filter, setFilter] = useState<AgendaFilter>("all")
  const [editing, setEditing] = useState<
    Item | "reminder" | "task" | "note" | null
  >(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()
    const timer = setInterval(tick, 60000)
    return () => clearInterval(timer)
  }, [])
  const today = now ? localInput(now, zone).slice(0, 10) : ""
  const result = useQuery({
    queryKey: [...queryKeys.items.lists(), "dashboard", user?.id, zone, today],
    queryFn: () => loadDashboard(inputToUtc(`${today}T00:00`, zone)),
    enabled: !!today && !!user,
    refetchInterval: 60000,
  })
  const items = result.data?.items ?? []
  const open = items.filter((item) =>
    ["active", "in_progress", "snoozed"].includes(item.status)
  )
  const dayOf = (value: string | null) =>
    value ? localInput(new Date(value), zone).slice(0, 10) : ""
  const done = items.filter(
    (item) => item.status === "done" && dayOf(item.completedAt) === today
  )
  const todayOpen = open.filter((item) => dayOf(scheduledAt(item)) === today)
  const reminders = open.filter((item) => item.kind === "reminder")
  const tasks = open.filter((item) => item.kind === "task")
  const priority = reminders.filter((item) => (item.priority ?? 3) <= 2)
  const upcoming = open.filter(
    (item) =>
      item.kind === "event" &&
      scheduledAt(item) &&
      scheduledAt(item)! >= (now?.toISOString() ?? "")
  )
  const overdue = open.filter(
    (item) => scheduledAt(item) && dayOf(scheduledAt(item)) < today
  )
  const ready = !!today && result.isSuccess
  const hour = now ? Number(localInput(now, zone).slice(11, 13)) : 0
  const greeting = !now
    ? t("Selamat datang", "Welcome")
    : hour < 11
      ? t("Selamat pagi", "Good morning")
      : hour < 15
        ? t("Selamat siang", "Good afternoon")
        : hour < 18
          ? t("Selamat sore", "Good afternoon")
          : t("Selamat malam", "Good evening")
  const name = user?.displayName?.split(" ")[0]
  const quickActions = [
    {
      kind: "reminder" as const,
      icon: <BellRingIcon data-icon="inline-start" />,
      label: t("Pengingat", "Reminder"),
      aria: t("Tambah pengingat", "Add reminder"),
    },
    {
      kind: "task" as const,
      icon: <ListTodoIcon data-icon="inline-start" />,
      label: t("Tugas", "Task"),
      aria: t("Tambah tugas", "Add task"),
    },
    {
      kind: "note" as const,
      icon: <NotebookPenIcon data-icon="inline-start" />,
      label: t("Catatan", "Note"),
      aria: t("Tambah catatan", "Add note"),
    },
  ]

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-7">
      <header className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm text-muted-foreground">
              {today ? dayLabel(today, locale) : t("Hari ini", "Today")}
              <span aria-hidden="true"> · </span>
              <span className="text-xs">{zone}</span>
            </p>
            <h1 className="text-h1">
              {greeting}
              {name ? (
                <>
                  , <span className="text-primary-text">{name}.</span>
                </>
              ) : (
                "."
              )}
            </h1>
          </div>
          <Button
            variant="text"
            iconOnly
            aria-label={t("Muat ulang dashboard", "Refresh dashboard")}
            title={
              result.dataUpdatedAt
                ? t(
                    `Diperbarui ${new Date(result.dataUpdatedAt).toLocaleTimeString(locale, { timeZone: zone, hour: "2-digit", minute: "2-digit" })}`,
                    `Updated ${new Date(result.dataUpdatedAt).toLocaleTimeString(locale, { timeZone: zone, hour: "2-digit", minute: "2-digit" })}`
                  )
                : undefined
            }
            disabled={result.isFetching || !today}
            onClick={() => void result.refetch()}
          >
            <RefreshCwIcon
              className={cn(result.isFetching && "motion-safe:animate-spin")}
            />
          </Button>
        </div>
        <div
          className="grid grid-cols-3 gap-2 sm:flex"
          role="group"
          aria-label={t("Aksi cepat", "Quick actions")}
        >
          {quickActions.map((action) => (
            <Button
              key={action.kind}
              variant="outlined"
              disabled={!now}
              aria-label={action.aria}
              className="min-h-11 bg-card"
              onClick={() => setEditing(action.kind)}
            >
              {action.icon}
              {action.label}
            </Button>
          ))}
        </div>
      </header>
      <TodaySummary
        ready={ready}
        done={done.length}
        left={todayOpen.length}
        reminders={{
          open: reminders.length,
          snoozed: reminders.filter((item) => item.status === "snoozed").length,
          priority: priority.length,
        }}
        tasks={{
          open: tasks.length,
          doing: tasks.filter((item) => item.status === "in_progress").length,
        }}
      />
      {ready && (
        <TodayOverdue items={overdue} zone={zone} onEdit={setEditing} />
      )}
      <TodayAgenda
        filter={filter}
        onFilter={setFilter}
        lists={{
          all: todayOpen.toSorted(byTime),
          priority: priority.toSorted(byTime),
          tasks: tasks.toSorted(byTime),
          events: upcoming.toSorted(byTime),
        }}
        status={result.isError ? "error" : ready ? "success" : "pending"}
        zone={zone}
        onEdit={setEditing}
        onCreate={() => setEditing("reminder")}
        onRetry={() => void result.refetch()}
      />
      {editing === "note" ? (
        <NoteEditor onClose={() => setEditing(null)} />
      ) : (
        editing &&
        (editing === "task" ||
        (typeof editing === "object" && editing.kind === "task") ? (
          <TaskEditor
            key={typeof editing === "string" ? editing : editing.id}
            item={typeof editing === "object" ? editing : undefined}
            zone={zone}
            onClose={() => setEditing(null)}
          />
        ) : typeof editing === "object" && editing.kind === "event" ? (
          <EventEditor
            item={editing}
            zone={zone}
            onClose={() => setEditing(null)}
          />
        ) : (
          <ReminderEditor
            key={typeof editing === "string" ? editing : editing.id}
            item={typeof editing === "object" ? editing : undefined}
            zone={zone}
            onClose={() => setEditing(null)}
          />
        ))
      )}
    </div>
  )
}
