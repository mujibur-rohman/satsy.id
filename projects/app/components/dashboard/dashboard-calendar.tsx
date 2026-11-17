"use client"

import { UnstyledButton } from "@mantine/core"
import { useState } from "react"
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react"
import { useI18n } from "@/components/locale-provider"
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardAction,
  Badge,
  Empty,
  EmptyHeader,
  EmptyDescription,
} from "@/components/mantine/primitives"
import type { Item } from "@/lib/api/types"
import { localInput, scheduledAt, displayTime } from "@/lib/agenda"
import {
  calendarDays,
  monthLabel,
  moveMonth,
  dayLabel,
} from "@/lib/event-calendar"
import { cn } from "@/lib/utils"

export function DashboardCalendar({
  items,
  today,
  zone,
  onEdit,
  onSelectDay,
  selectedDay,
}: {
  items: Item[]
  today: string
  zone: string
  onEdit: (item: Item) => void
  onSelectDay: (day: string) => void
  selectedDay: string
}) {
  const { locale, t } = useI18n()
  const [month, setMonth] = useState(today.slice(0, 7))
  const dayOf = (item: Item) =>
    scheduledAt(item)
      ? localInput(new Date(scheduledAt(item)!), zone).slice(0, 10)
      : ""
  const counts = new Map<string, number>()
  items.forEach((item) => {
    const day = dayOf(item)
    if (day) counts.set(day, (counts.get(day) ?? 0) + 1)
  })
  const events = items
    .filter((item) => item.kind === "event" && dayOf(item) >= selectedDay)
    .sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""))
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="flex items-center gap-2">
            <CalendarDaysIcon className="size-4 text-primary-text" />
            {monthLabel(month, locale)}
          </h2>
        </CardTitle>
        <CardAction className="flex">
          <Button
            variant="text"
            iconOnly
            size="sm"
            onClick={() => setMonth(moveMonth(month, -1))}
            aria-label={t("Bulan sebelumnya", "Previous month")}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="text"
            iconOnly
            size="sm"
            onClick={() => setMonth(moveMonth(month, 1))}
            aria-label={t("Bulan berikutnya", "Next month")}
          >
            <ChevronRightIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div
          className="grid grid-cols-7 gap-1"
          aria-label={t("Pilih tanggal agenda", "Select an agenda date")}
        >
          {(locale === "en-US"
            ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
            : ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
          ).map((label) => (
            <span
              key={label}
              className="py-2 text-center text-[11px] text-muted-foreground"
            >
              {label}
            </span>
          ))}
          {calendarDays(month).map((day) => (
            <UnstyledButton
              key={day.key}
              onClick={() => {
                onSelectDay(day.key)
                if (!day.current) setMonth(day.key.slice(0, 7))
              }}
              aria-label={`${dayLabel(day.key, locale)}${counts.has(day.key) ? t(`, ${counts.get(day.key)} agenda`, `, ${counts.get(day.key)} scheduled`) : ""}`}
              aria-pressed={selectedDay === day.key}
              aria-current={today === day.key ? "date" : undefined}
              className={cn(
                "relative flex aspect-square min-h-8 items-center justify-center rounded-lg text-xs transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring",
                !day.current && "text-muted-foreground",
                today === day.key && "font-bold text-primary-text",
                selectedDay === day.key &&
                  "bg-primary text-primary-foreground hover:bg-primary-hover"
              )}
            >
              {day.day}
              {counts.has(day.key) && (
                <span className="absolute bottom-1 size-1 rounded-full bg-current" />
              )}
            </UnstyledButton>
          ))}
        </div>
        {selectedDay !== today && (
          <Button
            variant="outlined"
            size="sm"
            onClick={() => {
              setMonth(today.slice(0, 7))
              onSelectDay(today)
            }}
          >
            {t("Kembali ke hari ini", "Back to today")}
          </Button>
        )}
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium tracking-wide uppercase">
            {t("Acara berikutnya", "Upcoming events")}
          </h3>
          <Badge variant="light">{events.length}</Badge>
        </div>
        {events.length ? (
          <div className="flex flex-col gap-3">
            {events.slice(0, 3).map((item) => (
              <UnstyledButton
                key={item.id}
                onClick={() => onEdit(item)}
                className="flex flex-col gap-2 rounded-lg bg-secondary/50 p-3 text-left transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="text-xs text-primary-text">
                  {item.allDay ? t("Sepanjang hari · ", "All day · ") : ""}
                  {item.dueAt &&
                    (item.allDay
                      ? dayLabel(dayOf(item), locale)
                      : displayTime(item.dueAt, zone, locale))}
                </span>
                <span className="font-medium break-words">{item.title}</span>
                {item.body && (
                  <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {item.body}
                  </span>
                )}
              </UnstyledButton>
            ))}
          </div>
        ) : (
          <Empty className="p-3">
            <EmptyHeader>
              <EmptyDescription>
                {t("Belum ada acara mendatang.", "No upcoming events.")}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </CardContent>
    </Card>
  )
}
