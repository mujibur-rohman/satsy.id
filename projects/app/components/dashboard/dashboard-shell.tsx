"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar"
import { DashboardSearch } from "@/components/dashboard/dashboard-search"
import { ThemeToggle } from "@/components/theme-toggle"
import { useI18n } from "@/components/locale-provider"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { ROUTES } from "@/lib/routes"
import { cn } from "@/lib/utils"

/**
 * Rangka semua halaman di grup `(app)`. Tanpa maskot: layar padat data bukan
 * tempatnya (CLAUDE.md §Maskot) — yang boleh memakainya cuma empty state di
 * dalam halaman.
 */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { t } = useI18n()

  useEffect(() => {
    const titles: Record<string, string> = {
      [ROUTES.dashboard]: t("Hari Ini", "Today"),
      [ROUTES.reminders]: t("Pengingat", "Reminders"),
      [ROUTES.tasks]: t("Manajemen Tugas", "Tasks"),
      [ROUTES.notes]: t("Catatan", "Notes"),
      [ROUTES.events]: t("Acara", "Events"),
      [ROUTES.finance]: t("Keuangan", "Finance"),
      [ROUTES.files]: t("File", "Files"),
      [ROUTES.settings]: t("Pengaturan", "Settings"),
      [ROUTES.settingsPreferences]: t("Preferensi Satsy", "Satsy preferences"),
      [ROUTES.settingsConnections]: t("Koneksi & Grup", "Connections & Groups"),
      [ROUTES.settingsEnergy]: "Energy",
      [ROUTES.settingsGroups]: t("Grup", "Groups"),
      [ROUTES.subscription]: t("Langganan", "Subscription"),
      [ROUTES.history]: t("Riwayat", "History"),
      [ROUTES.privacy]: t("Data & Privasi", "Data & Privacy"),
    }
    document.title = `${titles[pathname] ?? "Satsy"} · Satsy`
  }, [pathname, t])

  return (
    <SidebarProvider>
      <DashboardSidebar />

      <SidebarInset>
        <header
          className={cn(
            "sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-border bg-background px-4",
            pathname === ROUTES.finance && "md:hidden"
          )}
        >
          <SidebarTrigger className="min-h-11 min-w-11" />
          <span className="font-heading text-h3 text-foreground md:sr-only">
            Satsy
          </span>
          <DashboardSearch />
          <ThemeToggle />
        </header>

        <div
          className={cn(
            "flex flex-1 flex-col gap-8 px-4 py-6 sm:px-8 sm:py-8",
            pathname === ROUTES.finance && "md:px-5 md:py-5"
          )}
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
