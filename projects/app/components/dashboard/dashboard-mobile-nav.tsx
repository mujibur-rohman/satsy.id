"use client"

import { UnstyledButton } from "@mantine/core"

import Link from "@/components/app-link"
import { usePathname } from "next/navigation"
import {
  CalendarCheckIcon,
  ListTodoIcon,
  MenuIcon,
  NotebookPenIcon,
  WalletCardsIcon,
} from "lucide-react"
import { useWorkspaceNavigation } from "./workspace-navigation"
import { useI18n } from "@/components/locale-provider"
import { ROUTES } from "@/lib/routes"

export function DashboardMobileNav() {
  const pathname = usePathname()
  const { setOpenMobile, openMobile } = useWorkspaceNavigation()
  const { t } = useI18n()
  const pages = [
    {
      href: ROUTES.dashboard,
      icon: CalendarCheckIcon,
      label: t("Hari ini", "Today"),
    },
    { href: ROUTES.tasks, icon: ListTodoIcon, label: t("Tugas", "Tasks") },
    { href: ROUTES.notes, icon: NotebookPenIcon, label: t("Catatan", "Notes") },
    {
      href: ROUTES.finance,
      icon: WalletCardsIcon,
      label: t("Keuangan", "Finance"),
    },
  ]
  const moreActive = !pages.some(
    ({ href }) => pathname === href || pathname.startsWith(href + "/")
  )
  return (
    <nav
      className="workspace-bottom-nav"
      aria-label={t("Navigasi utama", "Main navigation")}
    >
      {pages.map(({ href, icon: Icon, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={
            pathname === href || pathname.startsWith(href + "/")
              ? "page"
              : undefined
          }
          onClick={() => setOpenMobile(false)}
        >
          <span>
            <Icon size={21} strokeWidth={1.7} aria-hidden="true" />
          </span>
          {label}
        </Link>
      ))}
      <UnstyledButton
        type="button"
        aria-label={t("Menu lainnya", "More navigation")}
        aria-haspopup="dialog"
        aria-expanded={openMobile}
        data-active={moreActive || undefined}
        onClick={() => setOpenMobile(true)}
      >
        <span>
          <MenuIcon size={21} strokeWidth={1.7} aria-hidden="true" />
        </span>
        {t("Lainnya", "More")}
      </UnstyledButton>
    </nav>
  )
}
