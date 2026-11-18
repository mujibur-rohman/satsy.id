"use client"

import { useEffect, useState } from "react"
import { AppShell, Box, Burger, Drawer, Group, Text } from "@mantine/core"
import { ProductThemeToggle } from "@/components/mantine/theme-toggle"
import { WorkspaceNavigationContext } from "./workspace-navigation"
import Link from "@/components/app-link"
import { DashboardMobileNav } from "./dashboard-mobile-nav"
import { usePathname } from "next/navigation"
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar"
import { DashboardSearch } from "@/components/dashboard/dashboard-search"
import { useI18n } from "@/components/locale-provider"
import { ROUTES } from "@/lib/routes"
import { cn } from "@/lib/utils"

/**
 * Rangka semua halaman di grup `(app)`. Tanpa maskot: layar padat data bukan
 * tempatnya (CLAUDE.md §Maskot) — yang boleh memakainya cuma empty state di
 * dalam halaman.
 */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const [openMobile, setOpenMobile] = useState(false)
  const [openDesktop, setOpenDesktop] = useState(true)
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
      [ROUTES.financeTransactions]: t("Transaksi", "Transactions"),
      [ROUTES.financeBudgets]: t("Budget", "Budgets"),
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

  const title = pathname.startsWith(ROUTES.settingsRoot)
    ? t("Pengaturan", "Settings")
    : ({
        [ROUTES.dashboard]: t("Hari Ini", "Today"),
        [ROUTES.reminders]: t("Pengingat", "Reminders"),
        [ROUTES.tasks]: t("Manajemen Tugas", "Tasks"),
        [ROUTES.notes]: t("Catatan", "Notes"),
        [ROUTES.events]: t("Acara", "Events"),
        [ROUTES.finance]: t("Keuangan", "Finance"),
        [ROUTES.financeTransactions]: t("Transaksi", "Transactions"),
        [ROUTES.financeBudgets]: t("Budget", "Budgets"),
        [ROUTES.files]: t("Manajemen File", "Files"),
        [ROUTES.subscription]: t("Langganan", "Subscription"),
        [ROUTES.history]: t("Riwayat", "History"),
        [ROUTES.privacy]: t("Data & Privasi", "Data & Privacy"),
      }[pathname] ?? "Satsy")
  return (
    <WorkspaceNavigationContext.Provider value={{ openMobile, setOpenMobile }}>
      <AppShell
        className="workspace-shell"
        layout="alt"
        header={{ height: 56 }}
        navbar={{
          width: 224,
          breakpoint: "sm",
          collapsed: { mobile: true, desktop: !openDesktop },
        }}
        padding={0}
      >
        <AppShell.Header className="workspace-header">
          <Group gap="md" wrap="nowrap" w="100%">
            <Burger
              size="sm"
              opened={openDesktop}
              onClick={() => setOpenDesktop(!openDesktop)}
              visibleFrom="sm"
              aria-label={t("Buka navigasi", "Open navigation")}
            />
            <Text
              component={Link}
              href={ROUTES.dashboard}
              hiddenFrom="sm"
              className="workspace-wordmark"
            >
              Satsy
            </Text>
            <Text
              size="sm"
              fw={600}
              visibleFrom="sm"
              className="workspace-current-page"
            >
              {title}
            </Text>
            <Box flex={1} />
            <DashboardSearch />
            <ProductThemeToggle />
          </Group>
        </AppShell.Header>
        <AppShell.Navbar className="workspace-sidebar" visibleFrom="sm">
          <DashboardSidebar />
        </AppShell.Navbar>
        <AppShell.Main className="workspace-inset">
          <div
            id="workspace-main"
            className={cn(
              "workspace-content flex min-w-0 flex-1 flex-col gap-6",
              pathname.startsWith(ROUTES.finance) && "workspace-finance-content"
            )}
          >
            {children}
          </div>
        </AppShell.Main>
        <Drawer
          opened={openMobile}
          onClose={() => setOpenMobile(false)}
          size={300}
          padding={0}
          withCloseButton
          closeButtonProps={{
            "aria-label": t("Tutup navigasi", "Close navigation"),
          }}
          title={t("Navigasi Satsy", "Satsy navigation")}
          classNames={{ body: "workspace-drawer-body" }}
        >
          <DashboardSidebar />
        </Drawer>
        <DashboardMobileNav />
      </AppShell>
    </WorkspaceNavigationContext.Provider>
  )
}
