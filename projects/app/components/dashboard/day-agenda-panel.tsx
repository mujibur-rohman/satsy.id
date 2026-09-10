"use client"

import { useState } from "react"
import { CalendarDaysIcon, PlusIcon } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useI18n } from "@/components/locale-provider"
import { useCreateItem } from "@/hooks/use-items"
import type { Item } from "@/lib/api/types"
import { inputToUtc, localInput } from "@/lib/agenda"
import { dayLabel } from "@/lib/event-calendar"
import { AgendaEventCard } from "./agenda-event-card"

/** New events land here when the day gives no better hint. */
const DEFAULT_HOUR = 9

export function DayAgendaPanel({
  day,
  events,
  zone,
  today,
  category,
  onEdit,
  onAdd,
}: {
  day: string
  events: Item[]
  zone: string
  today: string
  /** Carried onto anything typed here, so a filtered day stays filtered. */
  category: string | null
  onEdit: (item: Item) => void
  onAdd: () => void
}) {
  const { locale, t } = useI18n()
  const [title, setTitle] = useState("")
  const create = useCreateItem()

  async function quickAdd(event: React.FormEvent) {
    event.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return

    const start = `${day}T${startingHour(day, today, zone)}`
    let dueAt: string
    let endsAt: string
    try {
      dueAt = inputToUtc(start, zone)
      endsAt = inputToUtc(`${day}T${nextHour(start)}`, zone)
    } catch (error) {
      // A clock that skips an hour for daylight saving, which Jakarta does
      // not have but an account abroad might.
      toast.error(
        error instanceof Error
          ? error.message
          : t("Pilih jam lain untuk acara ini.", "Pick another time for this event.")
      )
      return
    }

    try {
      await create.mutateAsync({
        kind: "event",
        title: trimmed,
        dueAt,
        endsAt,
        tags: category ? [category] : [],
      })
      setTitle("")
    } catch {
      // The mutation hook has already said what went wrong.
    }
  }

  return (
    <section
      className="overflow-hidden rounded-xl border border-border bg-card"
      aria-labelledby="agenda-day-title"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border p-4">
        <div className="min-w-0">
          <p className="text-caption text-muted-foreground">
            {day === today
              ? t("Agenda hari ini", "Today's agenda")
              : t("Agenda terpilih", "Selected day")}
          </p>
          <h2
            id="agenda-day-title"
            className="mt-1 text-h3 capitalize break-words"
          >
            {dayLabel(day, locale)}
          </h2>
        </div>
        {events.length > 0 && (
          <Badge variant="secondary" className="shrink-0" data-numeric>
            {t(`${events.length} acara`, `${events.length} events`)}
          </Badge>
        )}
      </div>

      {events.length ? (
        <ul className="flex flex-col p-4 pb-1">
          {events.map((item, index) => (
            <AgendaEventCard
              key={item.id}
              item={item}
              zone={zone}
              onEdit={onEdit}
              last={index === events.length - 1}
            />
          ))}
        </ul>
      ) : (
        <Empty className="py-8">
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
            <Button variant="outline" className="min-h-11" onClick={onAdd}>
              {t("Atur acara lengkap", "Set up a full event")}
            </Button>
          </EmptyContent>
        </Empty>
      )}

      <form
        onSubmit={quickAdd}
        className="flex flex-col gap-2 border-t border-border p-4"
      >
        <label
          htmlFor="quick-add-event"
          className="text-caption text-muted-foreground"
        >
          {t("Tambah cepat", "Quick add")}
        </label>
        <div className="flex gap-2">
          <Input
            id="quick-add-event"
            value={title}
            maxLength={500}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("Nama acara", "Event name")}
            className="min-h-11"
          />
          <Button
            type="submit"
            className="min-h-11 shrink-0"
            disabled={create.isPending || !title.trim()}
          >
            {create.isPending ? <Spinner /> : <PlusIcon />}
            {t("Tambah", "Add")}
          </Button>
        </div>
        <p className="text-caption text-faint-foreground">
          {t(
            "Durasi satu jam. Detailnya bisa diubah setelah tersimpan.",
            "One hour long. Details can be changed after saving."
          )}
        </p>
      </form>
    </section>
  )
}

/**
 * The next round hour when the day is today, so "rapat" typed at 14:20 lands
 * at 15:00 rather than in the morning that has already gone.
 */
function startingHour(day: string, today: string, zone: string): string {
  if (day !== today) return `${String(DEFAULT_HOUR).padStart(2, "0")}:00`
  const hour = Number(localInput(new Date(), zone).slice(11, 13)) + 1
  return hour > 22 ? "23:00" : `${String(hour).padStart(2, "0")}:00`
}

function nextHour(start: string): string {
  const hour = Number(start.slice(11, 13))
  return hour >= 23 ? "23:59" : `${String(hour + 1).padStart(2, "0")}:00`
}
