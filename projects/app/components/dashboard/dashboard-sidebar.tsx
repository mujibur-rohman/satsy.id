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
import { useI18n } from "@/components/locale-provider"
import { useSession } from "@/hooks/use-session"
import { ROUTES } from "@/lib/routes"

interface NavItem {
  label: [indonesian: string, english: string]
  icon: LucideIcon
  /** Belum ada rutenya — halamannya menyusul (F10 §5). */
  href?: string
}

const WORK: NavItem[] = [
  {
    label: ["Hari Ini", "Today"],
    icon: CalendarCheckIcon,
    href: ROUTES.dashboard,
  },
  { label: ["Pengingat", "Reminders"], icon: BellIcon, href: ROUTES.reminders },
  {
    label: ["Manajemen Tugas", "Tasks"],
    icon: ListTodoIcon,
    href: ROUTES.tasks,
  },
  { label: ["Catatan", "Notes"], icon: NotebookPenIcon, href: ROUTES.notes },
  { label: ["Acara", "Events"], icon: CalendarDaysIcon, href: ROUTES.events },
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
  },
  {
    label: ["Data & Privasi", "Data & Privacy"],
    icon: ShieldCheckIcon,
    href: ROUTES.privacy,
  },
]

export function DashboardSidebar() {
  const pathname = usePathname()
  const { t } = useI18n()
  const { user } = useSession()
  const visibleWork =
    user?.plan === "free"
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
        />
        <NavGroup
          label={t("Akun", "Account")}
          items={ACCOUNT}
          pathname={pathname}
        />
      </SidebarContent>

      <DashboardUser />
    </Sidebar>
  )
}

function NavGroup({
  label,
  items,
  pathname,
}: {
  label: string
  items: NavItem[]
  pathname: string
}) {
  const { t } = useI18n()

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(({ label: item, icon: Icon, href }) => (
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
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
