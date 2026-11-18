"use client"

import Link from "@/components/app-link"
import { ArrowRightIcon, TriangleAlertIcon } from "lucide-react"
import { useI18n } from "@/components/locale-provider"
import type { Item } from "@/lib/api/types"
import { ROUTES } from "@/lib/routes"
import { buttonVariants } from "@/components/mantine/primitives"
import {
  CompoundTabs,
  CompoundTabsList,
  CompoundTabsTrigger,
  CompoundTabsContent,
} from "@/components/mantine/overlays"
import { AgendaRow } from "./agenda-row"
import { AgendaLoading, AgendaError, AgendaEmpty } from "./agenda-feedback"

const LIMIT = 6

export type AgendaFilter = "all" | "priority" | "tasks" | "events"

/**
 * Earlier items that are still open. Renders nothing when the list is empty.
 *
 * @example
 * <TodayOverdue items={overdue} zone="Asia/Jakarta" onEdit={setEditing} />
 */
export function TodayOverdue({
  items,
  zone,
  onEdit,
}: {
  items: Item[]
  zone: string
  onEdit: (item: Item) => void
}) {
  const { t } = useI18n()
  if (!items.length) return null
  return (
    <section
      aria-labelledby="today-overdue-title"
      className="flex flex-col gap-2 rounded-2xl bg-warning-tint p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2 text-warning-text">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
          <div className="flex flex-col">
            <h2 id="today-overdue-title" className="text-sm font-semibold">
              {t("Masih perlu perhatian", "Still needs attention")}
            </h2>
            <p className="text-xs">
              {t(
                `${items.length} agenda sebelumnya belum selesai.`,
                `${items.length} earlier items are still open.`
              )}
            </p>
          </div>
        </div>
        <Link
          href={ROUTES.reminders}
          className={buttonVariants({ variant: "text", size: "sm" })}
        >
          {t("Lihat", "View")}
        </Link>
      </div>
      <ul className="flex flex-col gap-1 [&>li]:bg-card">
        {items.slice(0, 2).map((item) => (
          <AgendaRow key={item.id} item={item} zone={zone} onEdit={onEdit} />
        ))}
      </ul>
    </section>
  )
}

/**
 * Today's agenda with four tabs: today, high-priority reminders, active tasks
 * and upcoming events. Shows at most six rows and links to the full page.
 *
 * - `lists`: the items for each tab, already sorted.
 * - `status`: the dashboard query state, for loading and error views.
 *
 * @example
 * <TodayAgenda
 *   filter={filter}
 *   onFilter={setFilter}
 *   lists={{ all, priority, tasks, events }}
 *   status="success"
 *   zone="Asia/Jakarta"
 *   onEdit={setEditing}
 *   onCreate={() => setEditing("reminder")}
 *   onRetry={() => void result.refetch()}
 * />
 */
export function TodayAgenda({
  filter,
  onFilter,
  lists,
  status,
  zone,
  onEdit,
  onCreate,
  onRetry,
}: {
  filter: AgendaFilter
  onFilter: (value: AgendaFilter) => void
  lists: Record<AgendaFilter, Item[]>
  status: "pending" | "error" | "success"
  zone: string
  onEdit: (item: Item) => void
  onCreate: () => void
  onRetry: () => void
}) {
  const { t } = useI18n()
  const tabs: { value: AgendaFilter; label: string; href: string }[] = [
    { value: "all", label: t("Hari ini", "Today"), href: ROUTES.reminders },
    {
      value: "priority",
      label: t("Prioritas", "Priority"),
      href: ROUTES.reminders,
    },
    { value: "tasks", label: t("Tugas", "Tasks"), href: ROUTES.tasks },
    { value: "events", label: t("Acara", "Events"), href: ROUTES.events },
  ]
  const current = tabs.find((tab) => tab.value === filter)!
  const items = lists[filter]
  return (
    <section
      aria-labelledby="today-agenda-title"
      className="flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="today-agenda-title" className="text-h3">
          {t("Agenda", "Agenda")}
        </h2>
        <Link
          href={current.href}
          className={buttonVariants({ variant: "text", size: "sm" })}
        >
          {t("Lihat semua", "See all")}
          <ArrowRightIcon data-icon="inline-end" />
        </Link>
      </div>
      <CompoundTabs
        value={filter}
        onValueChange={(value) => onFilter(value as AgendaFilter)}
      >
        <div className="overflow-x-auto pb-1">
          <CompoundTabsList className="h-10">
            {tabs.map((tab) => (
              <CompoundTabsTrigger
                key={tab.value}
                value={tab.value}
                className="px-3"
              >
                {tab.label}
                {status === "success" && (
                  <span className="text-xs tabular-nums opacity-70">
                    {lists[tab.value].length}
                  </span>
                )}
              </CompoundTabsTrigger>
            ))}
          </CompoundTabsList>
        </div>
        <CompoundTabsContent value={filter}>
          {status === "pending" ? (
            <AgendaLoading />
          ) : status === "error" ? (
            <AgendaError retry={onRetry} />
          ) : items.length ? (
            <>
              <ul className="flex flex-col gap-2 [&>li]:bg-card [&>li]:ring-1 [&>li]:ring-border">
                {items.slice(0, LIMIT).map((item) => (
                  <AgendaRow
                    key={item.id}
                    item={item}
                    zone={zone}
                    onEdit={onEdit}
                  />
                ))}
              </ul>
              {items.length > LIMIT && (
                <p className="mt-3 text-xs text-muted-foreground">
                  {t(
                    `Menampilkan ${LIMIT} dari ${items.length}.`,
                    `Showing ${LIMIT} of ${items.length}.`
                  )}{" "}
                  <Link
                    href={current.href}
                    className="text-primary-text underline-offset-4 hover:underline"
                  >
                    {t("Buka daftar lengkap", "Open the full list")}
                  </Link>
                </p>
              )}
            </>
          ) : (
            <AgendaEmpty onCreate={onCreate} />
          )}
        </CompoundTabsContent>
      </CompoundTabs>
    </section>
  )
}
