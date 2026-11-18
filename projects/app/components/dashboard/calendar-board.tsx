"use client"

import { useMemo, type ComponentType } from "react"
import {
  Calendar,
  type CalendarProps,
  type SlotInfo,
  type View,
} from "react-big-calendar"
import withDragAndDrop, {
  type EventInteractionArgs,
} from "react-big-calendar/lib/addons/dragAndDrop"

import { useI18n } from "@/components/locale-provider"
import type { Item } from "@/lib/api/types"
import { toCalendarEvents, type CalendarEvent } from "@/lib/calendar-events"
import { calendarDay, storedRange } from "@/lib/event-schedule"
import {
  calendarFormats,
  calendarLocalizer,
  calendarMessages,
} from "@/lib/calendar-localizer"
import { eventTone, toneClassName } from "@/lib/event-style"
import { cn } from "@/lib/utils"
import { CalendarEventContent } from "./calendar-event-chip"

const DragAndDropCalendar = withDragAndDrop<CalendarEvent, object>(
  Calendar as ComponentType<CalendarProps<CalendarEvent, object>>
)

/** Where a day or week view opens, rather than at midnight. */
const SCROLL_TO_HOUR = 7

const bothMidnights = (start: Date, end: Date) =>
  start.getHours() === 0 &&
  start.getMinutes() === 0 &&
  end.getHours() === 0 &&
  end.getMinutes() === 0

export interface CalendarRange {
  /**
   * Wall clock in the account timezone, `YYYY-MM-DDTHH:mm`, in the shape the
   * API stores: an all-day range ends at the midnight *after* its last day.
   */
  start: string
  end: string
  allDay: boolean
}

export function CalendarBoard({
  events,
  view,
  date,
  today,
  selected,
  zone,
  onView,
  onNavigate,
  onSelectDay,
  onOpenEvent,
  onDraftRange,
  onMoveEvent,
}: {
  events: Item[]
  view: View
  /** Wall clock day the grid is drawn around: `YYYY-MM-DD`. */
  date: string
  today: string
  selected: string
  zone: string
  onView: (view: View) => void
  onNavigate: (day: string) => void
  onSelectDay: (day: string) => void
  onOpenEvent: (item: Item) => void
  onDraftRange: (range: CalendarRange) => void
  onMoveEvent: (item: Item, range: CalendarRange) => void
}) {
  const { locale, isEnglish } = useI18n()
  const mapped = useMemo(() => toCalendarEvents(events, zone), [events, zone])
  const messages = useMemo(() => calendarMessages(isEnglish), [isEnglish])
  // Fresh Date objects on every render would restart the time grid's scroll
  // and re-run its layout for nothing.
  const anchorDate = useMemo(() => new Date(`${date}T00:00:00`), [date])
  const openAt = useMemo(
    () =>
      new Date(`1970-01-01T${String(SCROLL_TO_HOUR).padStart(2, "0")}:00:00`),
    []
  )

  function moved({
    event,
    start,
    end,
    isAllDay,
  }: EventInteractionArgs<CalendarEvent>) {
    onMoveEvent(
      event.item,
      storedRange(new Date(start), new Date(end), isAllDay ?? event.allDay)
    )
  }

  return (
    <div className="satsy-calendar p-2 sm:p-4" data-calendar-view={view}>
      <DragAndDropCalendar
        localizer={calendarLocalizer}
        culture={locale}
        formats={calendarFormats}
        messages={messages}
        events={mapped}
        view={view}
        onView={onView}
        date={anchorDate}
        onNavigate={(next) => onNavigate(calendarDay(next))}
        views={["month", "week", "day", "agenda"]}
        length={30}
        toolbar={false}
        step={30}
        timeslots={2}
        scrollToTime={openAt}
        selectable
        resizable
        onSelectEvent={(event) => onOpenEvent(event.item)}
        onSelectSlot={(slot: SlotInfo) => {
          const day = calendarDay(slot.start)
          onSelectDay(day)
          // A single tap only moves the reading position; a real drag across
          // slots is the one that offers to fill the range with something.
          if (slot.action === "click") return
          onDraftRange(
            storedRange(
              slot.start,
              slot.end,
              // Month cells are whole days by definition; in a time grid only
              // a drag along the all-day row lands on two midnights.
              view === "month" || bothMidnights(slot.start, slot.end)
            )
          )
        }}
        onEventDrop={moved}
        onEventResize={moved}
        eventPropGetter={(event) => ({
          className: toneClassName(eventTone(event.item)),
        })}
        dayPropGetter={(day) => ({
          className: cn(
            calendarDay(day) === selected && "rbc-satsy-selected",
            calendarDay(day) === today && "rbc-satsy-today"
          ),
        })}
        components={{ event: CalendarEventContent }}
        style={{
          height: view === "agenda" ? "auto" : "clamp(30rem, 68vh, 46rem)",
        }}
      />
    </div>
  )
}
