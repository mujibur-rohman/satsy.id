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
  LockIcon,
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
import { ROUTES } from "@/lib/routes"

interface NavItem {
  label: string
  icon: LucideIcon
  /** Belum ada rutenya — halamannya menyusul (F10 §5). */
  href?: string
}

const WORK: NavItem[] = [
  { label: "Hari Ini", icon: CalendarCheckIcon, href: ROUTES.dashboard },
  { label: "Pengingat", icon: BellIcon, href: ROUTES.reminders },
  { label: "Manajemen Tugas", icon: ListTodoIcon, href: ROUTES.tasks },
  { label: "Catatan", icon: NotebookPenIcon, href: ROUTES.notes },
  { label: "Acara", icon: CalendarDaysIcon, href: ROUTES.events },
  { label: "Manajemen File", icon: PaperclipIcon, href: ROUTES.files },
  { label: "Brankas", icon: LockIcon, href: ROUTES.vault },
  { label: "Kontak", icon: ContactRoundIcon, href: ROUTES.contacts },
]

const ACCOUNT: NavItem[] = [
  { label: "Pengaturan", icon: SettingsIcon, href: ROUTES.settings },
  { label: "Langganan", icon: CreditCardIcon, href: ROUTES.subscription },
  { label: "Data & Privasi", icon: ShieldCheckIcon, href: ROUTES.privacy },
]

export function DashboardSidebar() {
  const pathname = usePathname()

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
        <NavGroup label="Pekerjaan" items={WORK} pathname={pathname} />
        <NavGroup label="Akun" items={ACCOUNT} pathname={pathname} />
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
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(({ label: item, icon: Icon, href }) => (
            <SidebarMenuItem key={item}>
              {href ? (
                <SidebarMenuButton
                  isActive={pathname === href}
                  render={<Link href={href} />}
                >
                  <Icon aria-hidden="true" />
                  <span>{item}</span>
                </SidebarMenuButton>
              ) : (
                <>
                  <SidebarMenuButton disabled>
                    <Icon aria-hidden="true" />
                    <span>{item}</span>
                  </SidebarMenuButton>
                  <SidebarMenuBadge className="text-muted-foreground">
                    segera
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
