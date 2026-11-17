"use client"

import { useId, useState, type ReactNode } from "react"
import { ChevronDownIcon, SlidersHorizontalIcon } from "lucide-react"
import { Button } from "@/components/mantine/primitives"
import { useI18n } from "@/components/locale-provider"

/** Filters stay discoverable without pushing the list off a phone screen. */
export function WorkspaceFilters({
  children,
  count = 0,
}: {
  children: ReactNode
  count?: number
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const { t } = useI18n()
  return (
    <div className="workspace-filters" data-expanded={open}>
      <Button
        type="button"
        variant="outlined"
        className="workspace-filter-trigger"
        aria-label={t("Filter & urutan", "Filters & sort")}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontalIcon data-icon="inline-start" />
        {t("Filter", "Filter")}
        {count > 0 && <span className="workspace-filter-count">{count}</span>}
        <ChevronDownIcon data-icon="inline-end" />
      </Button>
      <div id={id} className="workspace-filter-panel">
        {children}
      </div>
    </div>
  )
}
