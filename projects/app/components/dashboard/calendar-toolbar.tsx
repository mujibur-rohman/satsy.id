"use client"

import {
  CalendarDaysIcon,
  Columns3Icon,
  LayoutGridIcon,
  ListIcon,
} from "lucide-react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useI18n } from "@/components/locale-provider"
import { useItemTags } from "@/hooks/use-items"
import type { CalendarView } from "@/lib/event-calendar"
import { FilterCombobox } from "./filter-combobox"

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
              <span className="hidden sm:inline">{labels[key]}</span>
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>

      {/* The dropdown only appears once there is something to choose between,
          so an account that never tags anything is not asked to filter by it. */}
      {(tags.data?.tags.length ?? 0) > 0 && (
        <FilterCombobox
          label={t("Kategori", "Category")}
          emptyLabel={t("Tidak ada kategori cocok.", "No matching category.")}
          value={category}
          onChange={onCategoryChange}
          options={[
            {
              value: ALL_CATEGORIES,
              label: t("Semua kategori", "All categories"),
            },
            ...(tags.data?.tags ?? []).map(({ tag, count }) => ({
              value: tag,
              label: `${tag} · ${count}`,
            })),
          ]}
        />
      )}
    </div>
  )
}
