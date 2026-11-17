"use client"

import {
  BellIcon,
  CalendarSyncIcon,
  MessageCircleIcon,
  SquareArrowOutUpRightIcon,
  SquarePenIcon,
  VideoIcon,
} from "lucide-react"

import { Badge, buttonVariants } from "@/components/mantine/primitives"
import { useI18n } from "@/components/locale-provider"
import type { Item } from "@/lib/api/types"
import { localInput } from "@/lib/agenda"
import { dayLabel, eventSpan } from "@/lib/event-calendar"
import {
  categoryOf,
  eventSource,
  eventTone,
  meetingLink,
  sourceLabel,
  toneClasses,
} from "@/lib/event-style"
import { cn } from "@/lib/utils"
import { EventActions } from "./event-actions"

/**
 * An event told in full: when, what, which category, and the two things a
 * person reaches for from a calendar — the joining link and whether the
 * heads-up is set.
 *
 * The dot and rail on the left carry the running order, so the panel reads as
 * one day rather than a stack of identical cards.
 */
export function AgendaEventCard({
  item,
  zone,
  onEdit,
  last,
}: {
  item: Item
  zone: string
  onEdit: (item: Item) => void
  /** Stops the rail from running past the day's last event. */
  last?: boolean
}) {
  const { locale, isEnglish, t } = useI18n()
  const tone = toneClasses(eventTone(item))
  const category = categoryOf(item)
  const link = meetingLink(item)
  const source = eventSource(item)
  const span = eventSpan(item, zone)
  const multiDay = !!span && span.from !== span.to

  const clock = (value: string) =>
    localInput(new Date(value), zone).slice(11, 16)
  const when = item.allDay
    ? t("Sepanjang hari", "All day")
    : item.dueAt
      ? `${clock(item.dueAt)}${item.endsAt ? ` – ${clock(item.endsAt)}` : ""}`
      : t("Tanpa waktu", "No time")

  return (
    <li className="flex gap-3">
      <div className="flex flex-col items-center pt-1.5">
        <span
          className={cn("size-2.5 shrink-0 rounded-4xl", tone.dot)}
          aria-hidden="true"
        />
        {!last && <span className="w-px flex-1 bg-border" aria-hidden="true" />}
      </div>

      <div className="min-w-0 flex-1 pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-label text-muted-foreground" data-numeric>
            {when}
          </span>
          {category && (
            <Badge
              variant="outline"
              className={cn("border-transparent", tone.chip)}
            >
              {category}
            </Badge>
          )}
        </div>

        <div className={cn("mt-2 rounded-xl p-3", tone.chip)}>
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 font-medium break-words">
              {item.title}
            </p>
            <EventActions item={item} onEdit={onEdit} className="-mt-2 -mr-2" />
          </div>

          {multiDay && span && (
            <p className="mt-1 text-caption text-muted-foreground capitalize">
              {t(
                `Sampai ${dayLabel(span.to, locale)}`,
                `Until ${dayLabel(span.to, locale)}`
              )}
            </p>
          )}

          {item.body && !multiDay && (
            <p className="mt-1 line-clamp-2 text-caption break-words text-muted-foreground">
              {item.body}
            </p>
          )}

          {link && (
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({
                variant: "outlined",
                size: "sm",
                className: "mt-3 min-h-11 bg-card",
              })}
            >
              <VideoIcon data-icon="inline-start" />
              {t("Gabung lewat", "Join on")} {link.label}
              <SquareArrowOutUpRightIcon data-icon="inline-end" />
            </a>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            {source === "google" ? (
              <CalendarSyncIcon className="size-3.5" aria-hidden="true" />
            ) : source === "chat" ? (
              <MessageCircleIcon className="size-3.5" aria-hidden="true" />
            ) : (
              <SquarePenIcon className="size-3.5" aria-hidden="true" />
            )}
            {sourceLabel(source, isEnglish)}
          </span>
          {item.leadMinutes ? (
            <span className="inline-flex items-center gap-1">
              <BellIcon className="size-3.5" aria-hidden="true" />
              {t(
                `Diingatkan ${item.leadMinutes} menit sebelumnya`,
                `Reminder ${item.leadMinutes} minutes ahead`
              )}
            </span>
          ) : null}
        </div>
      </div>
    </li>
  )
}
