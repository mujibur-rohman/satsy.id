"use client"

import { UnstyledButton } from "@mantine/core"

import { useMemo, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react"
import { toast } from "@/components/mantine/notifications"
import { cn } from "@/lib/utils"
import { UI_FEATURES } from "@/lib/ui-features"
import type { View } from "react-big-calendar"

import {
  Button,
  Skeleton,
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
} from "@/components/mantine/primitives"
import { useI18n } from "@/components/locale-provider"
import { useItems, useUpdateItem } from "@/hooks/use-items"
import { useIsMobile } from "@/hooks/use-mobile"
import { useSession } from "@/hooks/use-session"
import type { Item } from "@/lib/api/types"
import { messageForUser } from "@/lib/api/error"
import { inputToUtc } from "@/lib/agenda"
import {
  dayKey,
  dayLabel,
  eventsByDay,
  monthLabel,
  moveAnchor,
  viewBounds,
  weekLabel,
  type CalendarView,
} from "@/lib/event-calendar"
import { CalendarBoard, type CalendarRange } from "./calendar-board"
import { CalendarSyncCard } from "./calendar-sync-card"
import { ALL_CATEGORIES, CalendarToolbar } from "./calendar-toolbar"
import { DayAgendaPanel } from "./day-agenda-panel"
import { EventEditor } from "./event-editor"

type Editing =
  { mode: "edit"; item: Item } | { mode: "new"; range: CalendarRange }

export function EventsView() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const zone = user?.timezone ?? "Asia/Jakarta"
  const today = dayKey(new Date(), zone)

  const isMobile = useIsMobile()
  const [selectedView, setView] = useState<CalendarView | null>(null)
  const view = selectedView ?? (isMobile ? "agenda" : "month")
  /** The day a view is drawn around; the selected day is the one being read. */
  const [anchor, setAnchor] = useState(today)
  const [selected, setSelected] = useState(today)
  const [category, setCategory] = useState(ALL_CATEGORIES)
  const [editing, setEditing] = useState<Editing | null>(null)

  const result = useItems({
    kind: ["event"],
    status: ["active"],
    ...viewBounds(view, anchor, zone),
    ...(category === ALL_CATEGORIES ? {} : { tags: [category] }),
    limit: 200,
  })
  const update = useUpdateItem()

  const items = useMemo(() => result.data?.items ?? [], [result.data?.items])
  const byDay = useMemo(() => eventsByDay(items, zone), [items, zone])
  const selectedEvents = byDay.get(selected) ?? []

  function step(amount: number) {
    const next = moveAnchor(view, anchor, amount)
    setAnchor(next)
    // The panel follows the grid rather than staying on a day that is no
    // longer drawn — for a month that means its first day, for a week the
    // same weekday one week over.
    setSelected(next)
  }

  function goToday() {
    setAnchor(today)
    setSelected(today)
  }

  /**
   * A drag across empty slots opens the editor already filled in, and a drag
   * of an existing block saves straight away — the grid is the input here, so
   * asking for confirmation of what someone just did by hand would only get
   * in the way. `useUpdateItem` reports failures and the list rolls back.
   */
  function moveEvent(item: Item, range: CalendarRange) {
    try {
      update.mutate({
        id: item.id,
        allDay: range.allDay,
        dueAt: inputToUtc(range.start, zone),
        endsAt: inputToUtc(range.end, zone),
      })
    } catch (error) {
      toast.error(messageForUser(error))
    }
  }

  const agendaStart = new Date(`${anchor}T12:00:00Z`)
  const agendaEnd = new Date(`${moveAnchor("agenda", anchor, 1)}T12:00:00Z`)
  agendaEnd.setUTCDate(agendaEnd.getUTCDate() - 1)
  const agendaLabel = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).formatRange(agendaStart, agendaEnd)
  const periodLabel =
    view === "month"
      ? monthLabel(anchor.slice(0, 7), locale)
      : view === "week"
        ? weekLabel(anchor, locale)
        : view === "day"
          ? dayLabel(anchor, locale)
          : t("Agenda", "Agenda")

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="text-h1">{t("Acara & jadwal", "Events")}</h1>
            <p className="max-w-[60ch] text-muted-foreground">
              {t(
                "Jadwalmu hari ini dan yang akan datang.",
                "Your plans for today and the days ahead."
              )}
            </p>
          </div>
          <Button
            className="min-h-12 w-full sm:w-auto"
            onClick={() =>
              setEditing({ mode: "new", range: draftFor(selected) })
            }
          >
            <PlusIcon data-icon="inline-start" />
            {t("Tambah acara", "Add event")}
          </Button>
        </div>
        <CalendarToolbar
          view={view}
          onViewChange={setView}
          category={category}
          onCategoryChange={setCategory}
        />
      </header>

      <div
        className={cn(
          "grid items-start gap-6",
          (view === "month" || view === "week" || UI_FEATURES.googleCalendar) &&
            "lg:grid-cols-[minmax(0,1fr)_22rem]"
        )}
      >
        <section
          className="overflow-hidden rounded-xl border border-border bg-card"
          aria-label={t("Kalender acara", "Event calendar")}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <div className="min-w-0">
              <h2 className="text-h3 capitalize">{periodLabel}</h2>
              {view === "agenda" && (
                <p className="text-xs text-muted-foreground">{agendaLabel}</p>
              )}
              {anchor !== today && (
                <UnstyledButton
                  type="button"
                  className="mt-0.5 text-caption text-primary-text underline-offset-4 hover:underline"
                  onClick={goToday}
                >
                  {t("Kembali ke hari ini", "Back to today")}
                </UnstyledButton>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outlined"
                iconOnly
                className="size-11"
                aria-label={stepLabel(view, -1, t)}
                onClick={() => step(-1)}
              >
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="outlined"
                iconOnly
                className="size-11"
                aria-label={stepLabel(view, 1, t)}
                onClick={() => step(1)}
              >
                <ChevronRightIcon />
              </Button>
            </div>
          </div>

          {result.isPending ? (
            <div className="grid grid-cols-7 gap-1 p-4">
              {Array.from({ length: 35 }, (_, index) => (
                <Skeleton key={index} className="h-20 rounded-lg" />
              ))}
            </div>
          ) : result.isError ? (
            <div className="p-8 text-center">
              <p className="text-sm text-destructive-text">
                {t(
                  "Kalender belum bisa dimuat. Coba lagi.",
                  "The calendar could not be loaded. Try again."
                )}
              </p>
              <Button
                variant="outlined"
                className="mt-4 min-h-11"
                onClick={() => void result.refetch()}
              >
                {t("Coba lagi", "Try again")}
              </Button>
            </div>
          ) : view === "agenda" && items.length === 0 ? (
            <Empty className="workspace-calendar-empty">
              <EmptyHeader>
                <EmptyTitle>{t("Belum ada acara", "No events yet")}</EmptyTitle>
                <EmptyDescription>
                  {t(
                    "Tidak ada acara pada rentang ini.",
                    "There are no events in this date range."
                  )}
                </EmptyDescription>
              </EmptyHeader>
              <Button
                variant="outlined"
                onClick={() =>
                  setEditing({ mode: "new", range: draftFor(anchor) })
                }
              >
                <PlusIcon data-icon="inline-start" />
                {t("Buat acara", "Create event")}
              </Button>
            </Empty>
          ) : (
            <CalendarBoard
              events={items}
              view={view}
              date={anchor}
              today={today}
              selected={selected}
              zone={zone}
              onView={(next: View) => setView(next as CalendarView)}
              onNavigate={(day) => {
                setAnchor(day)
                setSelected(day)
              }}
              onSelectDay={setSelected}
              onOpenEvent={(item) => setEditing({ mode: "edit", item })}
              onDraftRange={(range) => setEditing({ mode: "new", range })}
              onMoveEvent={moveEvent}
            />
          )}
        </section>

        {/* The panel belongs to the grids that only hint at an event. The day
            and agenda views already read one out in full. */}
        {(view === "month" ||
          view === "week" ||
          UI_FEATURES.googleCalendar) && (
          <aside className="flex flex-col gap-6">
            {(view === "month" || view === "week") && (
              <DayAgendaPanel
                day={selected}
                events={selectedEvents}
                zone={zone}
                today={today}
                category={category === ALL_CATEGORIES ? null : category}
                onEdit={(item) => setEditing({ mode: "edit", item })}
                onAdd={() =>
                  setEditing({ mode: "new", range: draftFor(selected) })
                }
              />
            )}
            <CalendarSyncCard />
          </aside>
        )}
      </div>

      {editing && (
        <EventEditor
          key={editing.mode === "new" ? editing.range.start : editing.item.id}
          item={editing.mode === "edit" ? editing.item : undefined}
          draft={editing.mode === "new" ? editing.range : undefined}
          zone={zone}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

/** The shape a brand new event takes when nobody dragged a range for it. */
function draftFor(day: string): CalendarRange {
  return { start: `${day}T09:00`, end: `${day}T10:00`, allDay: false }
}

function stepLabel(
  view: CalendarView,
  direction: 1 | -1,
  t: (a: string, b: string) => string
) {
  const back = direction === -1
  if (view === "month")
    return back
      ? t("Bulan sebelumnya", "Previous month")
      : t("Bulan berikutnya", "Next month")
  if (view === "week")
    return back
      ? t("Minggu sebelumnya", "Previous week")
      : t("Minggu berikutnya", "Next week")
  if (view === "day")
    return back
      ? t("Hari sebelumnya", "Previous day")
      : t("Hari berikutnya", "Next day")
  return back
    ? t("30 hari sebelumnya", "Previous 30 days")
    : t("30 hari berikutnya", "Next 30 days")
}
