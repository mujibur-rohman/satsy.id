"use client"

import { BellRingIcon, Repeat2Icon } from "lucide-react"
import type { Item } from "@/lib/api/types"
import {
  describeLead,
  describeRecurrence,
  displayTime,
  scheduledAt,
} from "@/lib/agenda"
import { Badge } from "@/components/ui/badge"
import { AgendaActions } from "./agenda-actions"
import { useI18n } from "@/components/locale-provider"

export function AgendaRow({
  item,
  zone,
  onEdit,
}: {
  item: Item
  zone: string
  onEdit: (item: Item) => void
}) {
  const { locale, t } = useI18n()
  const done = item.status === "done"
  const time = scheduledAt(item)
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_44px] items-start gap-2 rounded-xl p-3 hover:bg-muted/40 sm:gap-4 sm:p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p
          className={
            done
              ? "break-words text-muted-foreground line-through"
              : "font-medium break-words"
          }
        >
          {item.title}
        </p>
        {item.body && (
          <p className="line-clamp-2 text-sm whitespace-pre-wrap text-muted-foreground">
            {item.body}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>
            {time
              ? displayTime(time, zone, locale)
              : t("Tanpa jadwal", "Unscheduled")}
          </span>
          <Badge variant="outline">
            {
              {
                reminder: t("Pengingat", "Reminder"),
                task: t("Tugas", "Task"),
                event: t("Acara", "Event"),
                contact: t("Kontak", "Contact"),
              }[item.kind]
            }
          </Badge>
          {item.status === "snoozed" && (
            <Badge variant="secondary">{t("Ditunda", "Snoozed")}</Badge>
          )}
          {done && <Badge variant="secondary">{t("Selesai", "Done")}</Badge>}
          {item.priority && item.priority <= 2 && (
            <Badge variant="secondary">
              {t("Prioritas tinggi", "High priority")}
            </Badge>
          )}
          {item.recurrence && (
            <span className="inline-flex items-center gap-1">
              <Repeat2Icon className="size-3" />
              {describeRecurrence(item.recurrence, locale)}
            </span>
          )}
          {item.leadMinutes && !done && (
            <span className="inline-flex items-center gap-1">
              <BellRingIcon className="size-3" />
              {describeLead(item.leadMinutes, locale)}
            </span>
          )}
        </div>
      </div>
      <AgendaActions item={item} zone={zone} onEdit={onEdit} />
    </li>
  )
}
