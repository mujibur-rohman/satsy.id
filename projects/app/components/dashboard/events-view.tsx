"use client"

import { useMemo, useState } from "react"
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { useItems } from "@/hooks/use-items"
import { useSession } from "@/hooks/use-session"
import type { Item } from "@/lib/api/types"
import {
  calendarDays,
  dayLabel,
  eventDay,
  monthBounds,
  monthKey,
  monthLabel,
  moveMonth,
  WEEKDAYS,
} from "@/lib/event-calendar"
import { cn } from "@/lib/utils"
import { EventEditor } from "./event-editor"
import { EventListItem } from "./event-list-item"
import { useI18n } from "@/components/locale-provider"

export function EventsView() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const zone = user?.timezone ?? "Asia/Jakarta"
  const today = monthKey(new Date(), zone) + localDaySuffix(new Date(), zone)
  const [month, setMonth] = useState(() => monthKey(new Date(), zone))
  const [selected, setSelected] = useState(today)
  const [editing, setEditing] = useState<Item | "new" | null>(null)
  const bounds = monthBounds(month, zone)
  const result = useItems({
    kind: ["event"],
    status: ["active"],
    ...bounds,
    limit: 200,
  })
  const days = useMemo(() => calendarDays(month), [month])
  const byDay = useMemo(() => {
    const grouped = new Map<string, Item[]>()
    for (const item of result.data?.items ?? []) {
      const key = eventDay(item, zone)
      grouped.set(key, [...(grouped.get(key) ?? []), item])
    }
    return grouped
  }, [result.data?.items, zone])
  const selectedEvents = byDay.get(selected) ?? []

  function changeMonth(amount: number) {
    const next = moveMonth(month, amount)
    setMonth(next)
    setSelected(
      next === monthKey(new Date(), zone)
        ? monthKey(new Date(), zone) + localDaySuffix(new Date(), zone)
        : `${next}-01`
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">{t("Acara", "Events")}</h1>
          <p className="text-muted-foreground">
            {t(
              "Lihat jadwal bulanan tanpa kehilangan detail harian.",
              "See the month without losing the daily details."
            )}
          </p>
        </div>
        <Button
          className="min-h-12 w-full sm:w-auto"
          onClick={() => setEditing("new")}
        >
          <PlusIcon data-icon="inline-start" />
          {t("Tambah acara", "Add event")}
        </Button>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section
          className="overflow-hidden rounded-2xl border border-border bg-card"
          aria-label={t(
            `Kalender ${monthLabel(month)}`,
            `${monthLabel(month, locale)} calendar`
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-border p-4 sm:p-6">
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              aria-label={t("Bulan sebelumnya", "Previous month")}
              onClick={() => changeMonth(-1)}
            >
              <ChevronLeftIcon />
            </Button>
            <div className="text-center">
              <h2 className="text-h3 capitalize">
                {monthLabel(month, locale)}
              </h2>
              <button
                className="mt-1 text-sm text-primary-text underline-offset-4 hover:underline"
                onClick={() => {
                  const current = monthKey(new Date(), zone)
                  setMonth(current)
                  setSelected(current + localDaySuffix(new Date(), zone))
                }}
              >
                {t("Kembali ke hari ini", "Back to today")}
              </button>
            </div>
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              aria-label={t("Bulan berikutnya", "Next month")}
              onClick={() => changeMonth(1)}
            >
              <ChevronRightIcon />
            </Button>
          </div>
          <div className="grid grid-cols-7 px-2 pt-3 sm:px-4">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="py-2 text-center text-xs text-muted-foreground"
              >
                {day}
              </span>
            ))}
          </div>
          {result.isPending ? (
            <div className="grid grid-cols-7 gap-1 p-2 sm:p-4">
              {Array.from({ length: 42 }, (_, index) => (
                <Skeleton key={index} className="aspect-square rounded-xl" />
              ))}
            </div>
          ) : result.isError ? (
            <div className="p-8 text-center">
              <p className="text-sm text-destructive-text">
                {t(
                  "Kalender belum bisa dimuat.",
                  "The calendar could not be loaded."
                )}
              </p>
              <Button
                variant="outline"
                className="mt-4 min-h-11"
                onClick={() => void result.refetch()}
              >
                {t("Coba lagi", "Try again")}
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1 p-2 pt-0 sm:p-4 sm:pt-0">
              {days.map((day) => {
                const count = byDay.get(day.key)?.length ?? 0
                const active = day.key === selected
                return (
                  <button
                    key={day.key}
                    aria-label={`${dayLabel(day.key, locale)}${count ? t(`, ${count} acara`, `, ${count} events`) : ""}`}
                    aria-pressed={active}
                    onClick={() => {
                      setSelected(day.key)
                      if (!day.current) setMonth(day.key.slice(0, 7))
                    }}
                    className={cn(
                      "relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:aspect-square",
                      !day.current && "text-faint-foreground",
                      day.key === today &&
                        !active &&
                        "bg-secondary font-medium",
                      active && "bg-primary text-primary-foreground"
                    )}
                  >
                    <span>{day.day}</span>
                    {count > 0 && (
                      <span
                        className={cn(
                          "h-1 w-5 rounded-full bg-primary",
                          active && "bg-primary-foreground"
                        )}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <section
          className="overflow-hidden rounded-2xl border border-border bg-card"
          aria-labelledby="selected-day-title"
        >
          <div className="border-b border-border p-5">
            <p className="text-sm text-muted-foreground">
              {t("Agenda", "Agenda")}
            </p>
            <h2 id="selected-day-title" className="mt-1 text-h3 capitalize">
              {dayLabel(selected, locale)}
            </h2>
          </div>
          {selectedEvents.length ? (
            <ul className="flex flex-col p-2">
              {selectedEvents.map((item) => (
                <EventListItem
                  key={item.id}
                  item={item}
                  zone={zone}
                  onEdit={setEditing}
                />
              ))}
            </ul>
          ) : (
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CalendarDaysIcon />
                </EmptyMedia>
                <EmptyTitle>{t("Belum ada acara", "No events yet")}</EmptyTitle>
                <EmptyDescription>
                  {t(
                    "Hari ini masih terbuka untuk rencana baru.",
                    "This day is still open for a new plan."
                  )}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setEditing("new")}
                >
                  {t("Tambah di tanggal ini", "Add on this date")}
                </Button>
              </EmptyContent>
            </Empty>
          )}
        </section>
      </div>
      {editing && (
        <EventEditor
          key={editing === "new" ? selected : editing.id}
          item={editing === "new" ? undefined : editing}
          day={editing === "new" ? selected : eventDay(editing, zone)}
          zone={zone}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function localDaySuffix(date: Date, zone: string) {
  return `-${new Intl.DateTimeFormat("en-CA", { timeZone: zone, day: "2-digit" }).format(date)}`
}
