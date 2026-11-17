"use client"

import {
  CalendarDaysIcon,
  Columns3Icon,
  LayoutGridIcon,
  ListIcon,
} from "lucide-react"

import { ToggleGroup, ToggleGroupItem } from "@/components/mantine/overlays"
import { useI18n } from "@/components/locale-provider"
import { useItemTags } from "@/hooks/use-items"
import type { CalendarView } from "@/lib/event-calendar"
import { DashboardSelect } from "./dashboard-select"

export const ALL_CATEGORIES = "all"

const VIEW_ICONS = {
  month: LayoutGridIcon,
  week: Columns3Icon,
  day: CalendarDaysIcon,
  agenda: ListIcon,
} as const

export function CalendarToolbar({
  view,
  onViewChange,
  category,
  onCategoryChange,
}: {
  view: CalendarView
  onViewChange: (view: CalendarView) => void
  category: string
  onCategoryChange: (category: string) => void
}) {
  const { t } = useI18n()
  const tags = useItemTags({ kind: ["event"] })

  const labels: Record<CalendarView, string> = {
    month: t("Bulan", "Month"),
    week: t("Minggu", "Week"),
    day: t("Hari", "Day"),
    agenda: t("Agenda", "Agenda"),
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <ToggleGroup
        className="workspace-calendar-views"
        variant="outline"
        value={[view]}
        onValueChange={(value) =>
          value[0] && onViewChange(value[0] as CalendarView)
        }
        aria-label={t("Tampilan kalender", "Calendar view")}
      >
        {(Object.keys(labels) as CalendarView[]).map((key) => {
          const Icon = VIEW_ICONS[key]
          return (
            <ToggleGroupItem
              key={key}
              value={key}
              aria-label={labels[key]}
              className="min-h-11 px-3"
            >
              <Icon data-icon="inline-start" />
              <span className="text-xs sm:text-sm">{labels[key]}</span>
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>

      {/* The dropdown only appears once there is something to choose between,
          so an account that never tags anything is not asked to filter by it. */}
      {(tags.data?.tags.length ?? 0) > 0 && (
        <DashboardSelect
          className="w-full sm:w-44 [&_button[data-slot=select-trigger]]:h-11"
          label={t("Kategori", "Category")}
          hideLabel
          value={category}
          onChange={onCategoryChange}
          options={[
            [ALL_CATEGORIES, t("Semua kategori", "All categories")],
            ...(tags.data?.tags ?? []).map(
              ({ tag, count }): [string, string] => [tag, `${tag} · ${count}`]
            ),
          ]}
        />
      )}
    </div>
  )
}
