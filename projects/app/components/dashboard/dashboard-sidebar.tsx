"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  CalendarCheckIcon,
  CreditCardIcon,
  ReceiptTextIcon,
  ZapIcon,
  ListTodoIcon,
  BellIcon,
  CalendarDaysIcon,
  NotebookPenIcon,
  PaperclipIcon,
  SettingsIcon,
  WalletCardsIcon,
  ChevronRightIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"

import {
  Sidebar,
  useSidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { DashboardUser } from "@/components/dashboard/dashboard-user"
import { EnergyPill } from "@/components/dashboard/energy-pill"
import { useI18n } from "@/components/locale-provider"
import { useSession } from "@/hooks/use-session"
import { useItemNavigationCounts } from "@/hooks/use-items"
import { planName } from "@/lib/plans"
import { ROUTES } from "@/lib/routes"

type NavBadge = "today" | "reminders" | "tasks" | "plan"

interface NavItem {
  label: [indonesian: string, english: string]
  icon: LucideIcon
  /** Belum ada rutenya — halamannya menyusul (F10 §5). */
  href?: string
  badge?: NavBadge
  children?: Array<{
    label: [indonesian: string, english: string]
    href: string
  }>
}

const WORK: NavItem[] = [
  {
    label: ["Hari Ini", "Today"],
    icon: CalendarCheckIcon,
    href: ROUTES.dashboard,
    badge: "today",
  },
  {
    label: ["Pengingat", "Reminders"],
    icon: BellIcon,
    href: ROUTES.reminders,
    badge: "reminders",
  },
  {
    label: ["Manajemen Tugas", "Tasks"],
    icon: ListTodoIcon,
    href: ROUTES.tasks,
    badge: "tasks",
  },
  { label: ["Catatan", "Notes"], icon: NotebookPenIcon, href: ROUTES.notes },
  { label: ["Acara", "Events"], icon: CalendarDaysIcon, href: ROUTES.events },
  {
    label: ["Keuangan", "Finance"],
    icon: WalletCardsIcon,
    href: ROUTES.finance,
  },
  {
    label: ["Manajemen File", "Files"],
    icon: PaperclipIcon,
    href: ROUTES.files,
  },
]

const ACCOUNT: NavItem[] = [
  {
    label: ["Energy", "Energy"],
    icon: ZapIcon,
    href: ROUTES.settingsEnergy,
  },
  {
    label: ["Riwayat", "History"],
    icon: ReceiptTextIcon,
    href: ROUTES.history,
  },
  {
    label: ["Langganan", "Subscription"],
    icon: CreditCardIcon,
    href: ROUTES.subscription,
    badge: "plan",
  },
  {
    label: ["Pengaturan", "Settings"],
    icon: SettingsIcon,
    href: ROUTES.settings,
    children: [
      { label: ["Akun", "Account"], href: ROUTES.settings },
      {
        label: ["Preferensi Satsy", "Satsy preferences"],
        href: ROUTES.settingsPreferences,
      },
      {
        label: ["Koneksi & Grup", "Connections & Groups"],
        href: ROUTES.settingsConnections,
      },
      { label: ["Data & privasi", "Data & privacy"], href: ROUTES.privacy },
    ],
  },
]

export function DashboardSidebar() {
  const pathname = usePathname()
  const { locale, t } = useI18n()
  const { user } = useSession()
  const { setOpenMobile } = useSidebar()
  const { data: counts } = useItemNavigationCounts()
  const badges: Partial<Record<NavBadge, string | number>> = {
    today: counts?.today,
    reminders: counts?.reminders,
    tasks: counts?.tasks,
    plan: planName(user?.plan, locale),
  }
  const visibleWork = false
    ? WORK.filter((item) => item.href !== ROUTES.files)
    : WORK

  return (
    <Sidebar collapsible="offcanvas" className="workspace-sidebar">
      <SidebarHeader className="flex-row items-center justify-between px-4 py-5">
        <Link
          href={ROUTES.landing}
          onClick={() => setOpenMobile(false)}
          className="font-heading text-3xl font-bold text-sidebar-foreground"
        >
          Satsy
        </Link>
        <Button
          variant="text"
          iconOnly
          className="min-h-11 min-w-11 md:hidden"
          aria-label={t("Tutup navigasi", "Close navigation")}
          onClick={() => setOpenMobile(false)}
        >
          <XIcon />
        </Button>
      </SidebarHeader>

      <SidebarContent>
        <NavGroup
          label={t("Pekerjaan", "Workspace")}
          items={visibleWork}
          pathname={pathname}
          badges={badges}
        />
        <NavGroup
          label={t("Akun", "Account")}
          items={ACCOUNT}
          pathname={pathname}
          badges={badges}
        />
      </SidebarContent>

      <EnergyPill />
      <DashboardUser />
    </Sidebar>
  )
}

function NavGroup({
  label,
  items,
  pathname,
  badges,
}: {
  label: string
  items: NavItem[]
  pathname: string
  badges: Partial<Record<NavBadge, string | number>>
}) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <NavMenuItem
              key={item.label[0]}
              item={item}
              pathname={pathname}
              badges={badges}
            />
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

function NavMenuItem({
  item,
  pathname,
  badges,
}: {
  item: NavItem
  pathname: string
  badges: Partial<Record<NavBadge, string | number>>
}) {
  const { t } = useI18n()
  const { setOpenMobile } = useSidebar()
  const { label, icon: Icon, href, badge, children } = item
  const childActive =
    children?.some((child) => child.href === pathname) ?? false
  const [manuallyExpanded, setManuallyExpanded] = useState(false)
  const [collapsedAtPath, setCollapsedAtPath] = useState<string | null>(null)
  const expanded =
    manuallyExpanded || (childActive && collapsedAtPath !== pathname)

  function toggleChildren() {
    if (expanded) {
      setManuallyExpanded(false)
      setCollapsedAtPath(pathname)
      return
    }

    setManuallyExpanded(true)
    setCollapsedAtPath(null)
  }

  return (
    <SidebarMenuItem>
      {children ? (
        <SidebarMenuButton
          type="button"
          isActive={childActive}
          aria-expanded={expanded}
          aria-controls="settings-submenu"
          onClick={toggleChildren}
        >
          <Icon aria-hidden="true" />
          <span>{t(...label)}</span>
          <ChevronRightIcon
            aria-hidden="true"
            className={
              expanded
                ? "ml-auto rotate-90 transition-transform duration-200 motion-reduce:transition-none"
                : "ml-auto transition-transform duration-200 motion-reduce:transition-none"
            }
          />
        </SidebarMenuButton>
      ) : href ? (
        <SidebarMenuButton
          isActive={pathname === href || pathname.startsWith(href + "/")}
          render={
            <Link
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              onClick={() => setOpenMobile(false)}
            />
          }
        >
          <Icon aria-hidden="true" />
          <span>{t(...label)}</span>
        </SidebarMenuButton>
      ) : (
        <>
          <SidebarMenuButton disabled>
            <Icon aria-hidden="true" />
            <span>{t(...label)}</span>
          </SidebarMenuButton>
          <SidebarMenuBadge className="text-muted-foreground">
            {t("segera", "soon")}
          </SidebarMenuBadge>
        </>
      )}

      {href && badge && badges[badge] !== undefined ? (
        <SidebarMenuBadge
          className={
            badge === "plan"
              ? "bg-success-tint px-2 text-success-text"
              : "bg-background/80"
          }
          aria-label={
            badge === "plan"
              ? t(`Paket ${badges[badge]}`, `${badges[badge]} plan`)
              : t(`${badges[badge]} item`, `${badges[badge]} items`)
          }
        >
          {typeof badges[badge] === "number" && badges[badge] > 99
            ? "99+"
            : badges[badge]}
        </SidebarMenuBadge>
      ) : null}

      {children && expanded ? (
        <SidebarMenuSub id="settings-submenu">
          {children.map((child) => (
            <SidebarMenuSubItem key={child.href}>
              <SidebarMenuSubButton
                isActive={pathname === child.href}
                render={
                  <Link
                    href={child.href}
                    aria-current={pathname === child.href ? "page" : undefined}
                    onClick={() => setOpenMobile(false)}
                  />
                }
              >
                <span>{t(...child.label)}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      ) : null}
    </SidebarMenuItem>
  )
}
