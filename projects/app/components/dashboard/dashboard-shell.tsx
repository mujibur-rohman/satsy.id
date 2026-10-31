"use client"

import { useEffect } from "react"
import Link from "next/link"
import { DashboardMobileNav } from "./dashboard-mobile-nav"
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
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      const root = document.documentElement
      const inset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop
      )
      root.style.setProperty(
        "--workspace-viewport-height",
        `${viewport.height}px`
      )
      root.style.setProperty("--workspace-keyboard-inset", `${inset}px`)
      root.dataset.workspaceKeyboard = String(inset > 150)
    }
    update()
    viewport.addEventListener("resize", update)
    return () => {
      viewport.removeEventListener("resize", update)
      document.documentElement.style.removeProperty(
        "--workspace-viewport-height"
      )
      document.documentElement.style.removeProperty(
        "--workspace-keyboard-inset"
      )
      delete document.documentElement.dataset.workspaceKeyboard
    }
  }, [])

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
    <SidebarProvider className="workspace-shell">
      <DashboardSidebar />

      <SidebarInset className="workspace-inset">
        <header className="workspace-header">
          <SidebarTrigger
            className="hidden min-h-11 min-w-11 md:inline-flex"
            aria-label={t("Buka navigasi", "Open navigation")}
          />
          <Link
            href={ROUTES.dashboard}
            className="workspace-brand md:hidden"
            aria-label={t("Satsy, hari ini", "Satsy, today")}
          >
            Satsy
          </Link>
          <DashboardSearch />
          <ThemeToggle />
        </header>

        <div
          className={cn(
            "workspace-content flex min-w-0 flex-1 flex-col gap-6",
            pathname === ROUTES.finance && "md:px-5 md:py-5"
          )}
        >
          {children}
        </div>
      </SidebarInset>
      <DashboardMobileNav />
    </SidebarProvider>
  )
}
