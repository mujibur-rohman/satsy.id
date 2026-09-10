"use client"

import type { EventProps } from "react-big-calendar"

import type { CalendarEvent } from "@/lib/calendar-events"
import { categoryOf, meetingLink } from "@/lib/event-style"

/**
 * What sits inside one event block. The grid supplies the time label and the
 * tint around it, so all that is left is the title plus two marks worth
 * carrying at chip size: the category, and whether there is a meeting to join.
 */
export function CalendarEventContent({ event }: EventProps<CalendarEvent>) {
  const category = categoryOf(event.item)
  const link = meetingLink(event.item)

  return (
    <span className="satsy-event">
      {link && (
        <span className="satsy-event-mark" aria-hidden="true">
          ●
        </span>
      )}
      <span className="satsy-event-title">{event.title}</span>
      {category && <span className="satsy-event-category">{category}</span>}
    </span>
  )
}
