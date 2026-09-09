"use client"

import { useEffect, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardAction,
} from "@/components/ui/card"
import { useI18n } from "@/components/locale-provider"
import type { Item } from "@/lib/api/types"
import { localInput, displayTime } from "@/lib/agenda"
import {
  calendarDays,
  monthLabel,
  moveMonth,
  dayLabel,
} from "@/lib/event-calendar"
import { cn } from "@/lib/utils"

export function TaskCalendar({
  items,
  zone,
  onEdit,
}: {
  items: Item[]
  zone: string
  onEdit: (item: Item) => void
}) {
  const { locale, t } = useI18n()
  const [today, setToday] = useState("")
  const [selectedMonth, setMonth] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  useEffect(() => {
    const tick = () => setToday(localInput(new Date(), zone).slice(0, 10))
    tick()
    const timer = setInterval(tick, 60000)
    return () => clearInterval(timer)
  }, [zone])
  const month = selectedMonth ?? today.slice(0, 7)
  const day = selected ?? today
  const dayOf = (item: Item) =>
    item.dueAt ? localInput(new Date(item.dueAt), zone).slice(0, 10) : ""
  const daily = items
    .filter((item) => dayOf(item) === day)
    .sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""))
  const undated = items.filter((item) => !item.dueAt)
  if (!month) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{monthLabel(month, locale)}</h2>
        </CardTitle>
        <CardAction className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("Bulan sebelumnya", "Previous month")}
            onClick={() => setMonth(moveMonth(month, -1))}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setMonth(null)
              setSelected(null)
            }}
          >
            {t("Hari ini", "Today")}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("Bulan berikutnya", "Next month")}
            onClick={() => setMonth(moveMonth(month, 1))}
          >
            <ChevronRightIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="grid grid-cols-7 gap-1">
          {(locale === "en-US"
            ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
            : ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
          ).map((label) => (
            <span
              key={label}
              className="py-2 text-center text-xs text-muted-foreground"
            >
              {label}
            </span>
          ))}
          {calendarDays(month).map((date) => {
            const tasks = items.filter((item) => dayOf(item) === date.key)
            return (
              <button
                key={date.key}
                onClick={() => {
                  setSelected(date.key)
                  if (!date.current) setMonth(date.key.slice(0, 7))
                }}
                aria-label={`${dayLabel(date.key, locale)}, ${tasks.length} ${t("tugas", "tasks")}`}
                aria-pressed={day === date.key}
                aria-current={today === date.key ? "date" : undefined}
                className={cn(
                  "flex min-h-16 min-w-0 flex-col gap-1 rounded-lg p-2 text-left text-xs outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring sm:min-h-24",
                  !date.current && "text-muted-foreground",
                  day === date.key && "bg-secondary ring-1 ring-primary",
                  today === date.key && "font-bold text-primary-text"
                )}
              >
                <span>{date.day}</span>
                {!!tasks.length && (
                  <>
                    <span className="sm:hidden">{tasks.length} •</span>
                    <span className="hidden truncate sm:block">
                      {tasks[0].title}
                    </span>
                    {tasks.length > 1 && (
                      <span className="hidden text-muted-foreground sm:block">
                        +{tasks.length - 1}
                      </span>
                    )}
                  </>
                )}
              </button>
            )
          })}
        </div>
        <section className="flex flex-col gap-3">
          <h3 className="text-h3">
            {dayLabel(day, locale)}{" "}
            <Badge variant="secondary">{daily.length}</Badge>
          </h3>
          {daily.length ? (
            daily.map((item) => (
              <button
                key={item.id}
                className="rounded-lg bg-secondary/40 p-3 text-left outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onEdit(item)}
              >
                <p
                  className={cn(
                    "font-medium break-words",
                    item.status === "done" && "line-through"
                  )}
                >
                  {item.title}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {displayTime(item.dueAt!, zone, locale)}
                </p>
              </button>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">
              {t(
                "Tidak ada tenggat pada tanggal ini.",
                "No deadlines on this date."
              )}
            </p>
          )}
        </section>
        {!!undated.length && (
          <section className="flex flex-col gap-2">
            <h3 className="text-h3">
              {t("Tanpa tenggat", "No deadline")}{" "}
              <Badge variant="secondary">{undated.length}</Badge>
            </h3>
            {undated.map((item) => (
              <button
                key={item.id}
                onClick={() => onEdit(item)}
                className="rounded-lg p-2 text-left text-sm hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              >
                {item.title}
              </button>
            ))}
          </section>
        )}
      </CardContent>
    </Card>
  )
}
