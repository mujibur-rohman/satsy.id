import type { ReactNode } from "react"
import {
  BellIcon,
  CalendarDaysIcon,
  ListTodoIcon,
  FolderIcon,
  NotebookPenIcon,
  WalletIcon,
} from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"

type Feature = "reminders" | "finance" | "events" | "tasks" | "files" | "notes"

export function LandingDashboardFrame({
  locale,
  feature,
  children,
}: {
  locale: SupportedLocale
  feature: Feature
  children: ReactNode
}) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const items = [
    { key: "reminders", label: t("Pengingat", "Reminders"), icon: BellIcon },
    { key: "tasks", label: t("Tugas", "Tasks"), icon: ListTodoIcon },
    { key: "notes", label: t("Catatan", "Notes"), icon: NotebookPenIcon },
    { key: "events", label: t("Acara", "Events"), icon: CalendarDaysIcon },
    { key: "finance", label: t("Keuangan", "Finance"), icon: WalletIcon },
    { key: "files", label: t("File", "Files"), icon: FolderIcon },
  ] as const
  const active = items.find((item) => item.key === feature)!

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-secondary/20 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2 text-label text-foreground">
          <span className="font-heading font-bold">Satsy</span>
          <span className="text-muted-foreground">/</span>
          <span>{active.label}</span>
        </div>
        <span className="text-caption text-muted-foreground">
          {t("Preview dashboard", "Dashboard preview")}
        </span>
      </div>
      <div className="lg:grid lg:grid-cols-[8.5rem_minmax(0,1fr)]">
        <aside
          aria-hidden="true"
          className="hidden border-r border-border bg-secondary/10 px-2 py-5 lg:block"
        >
          <p className="mb-3 px-2 text-caption text-muted-foreground">
            {t("Pekerjaan", "Workspace")}
          </p>
          <div className="space-y-1">
            {items.map(({ key, label, icon: Icon }) => (
              <div
                key={key}
                className={`flex items-center gap-2 rounded-lg px-2 py-2 text-caption ${key === feature ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground"}`}
              >
                <Icon className="size-3.5 shrink-0" />
                {label}
              </div>
            ))}
          </div>
        </aside>
        <div className="min-w-0 p-4 sm:p-6">{children}</div>
      </div>
    </div>
  )
}
