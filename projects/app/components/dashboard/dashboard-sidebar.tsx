"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  CalendarCheckIcon,
  CreditCardIcon,
  ListTodoIcon,
  BellIcon,
  CalendarDaysIcon,
  NotebookPenIcon,
  ContactRoundIcon,
  PaperclipIcon,
  SettingsIcon,
  ShieldCheckIcon,
  WalletCardsIcon,
  type LucideIcon,
} from "lucide-react"

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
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
  { label: ["Keuangan", "Finance"], icon: WalletCardsIcon, href: ROUTES.finance },
  {
    label: ["Manajemen File", "Files"],
    icon: PaperclipIcon,
    href: ROUTES.files,
  },
  {
    label: ["Kontak", "Contacts"],
    icon: ContactRoundIcon,
    href: ROUTES.contacts,
  },
]

const ACCOUNT: NavItem[] = [
  {
    label: ["Pengaturan", "Settings"],
    icon: SettingsIcon,
    href: ROUTES.settings,
  },
  {
    label: ["Langganan", "Subscription"],
    icon: CreditCardIcon,
    href: ROUTES.subscription,
    badge: "plan",
  },
  {
    label: ["Data & Privasi", "Data & Privacy"],
    icon: ShieldCheckIcon,
    href: ROUTES.privacy,
  },
]

export function DashboardSidebar() {
  const pathname = usePathname()
  const { locale, t } = useI18n()
  const { user } = useSession()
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
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="px-3 py-4">
        <Link
          href={ROUTES.landing}
          className="font-heading text-h3 text-sidebar-foreground"
        >
          Satsy
        </Link>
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
  const { t } = useI18n()

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(({ label: item, icon: Icon, href, badge }) => (
            <SidebarMenuItem key={item[0]}>
              {href ? (
                <SidebarMenuButton
                  isActive={pathname === href}
                  render={<Link href={href} />}
                >
                  <Icon aria-hidden="true" />
                  <span>{t(...item)}</span>
                </SidebarMenuButton>
              ) : (
                <>
                  <SidebarMenuButton disabled>
                    <Icon aria-hidden="true" />
                    <span>{t(...item)}</span>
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
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
