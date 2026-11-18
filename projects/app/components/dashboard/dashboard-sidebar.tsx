"use client"

import Link from "@/components/app-link"
import { usePathname } from "next/navigation"
import {
  Badge,
  Box,
  Divider,
  Group,
  NavLink,
  ScrollArea,
  Stack,
  Text,
} from "@mantine/core"
import {
  CalendarCheckIcon,
  CreditCardIcon,
  ReceiptTextIcon,
  ListTodoIcon,
  BellIcon,
  CalendarDaysIcon,
  NotebookPenIcon,
  PaperclipIcon,
  SettingsIcon,
  WalletCardsIcon,
  type LucideIcon,
} from "lucide-react"
import { DashboardUser } from "./dashboard-user"
import { EnergyPill } from "./energy-pill"
import { useI18n } from "@/components/locale-provider"
import { useSession } from "@/hooks/use-session"
import { useItemNavigationCounts } from "@/hooks/use-items"
import { planName } from "@/lib/plans"
import { ROUTES } from "@/lib/routes"
import { useWorkspaceNavigation } from "./workspace-navigation"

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
    children: [
      { label: ["Ringkasan", "Overview"], href: ROUTES.finance },
      {
        label: ["Transaksi", "Transactions"],
        href: ROUTES.financeTransactions,
      },
      { label: ["Budget", "Budgets"], href: ROUTES.financeBudgets },
    ],
  },
  {
    label: ["Manajemen File", "Files"],
    icon: PaperclipIcon,
    href: ROUTES.files,
    children: [
      { label: ["File saya", "My files"], href: ROUTES.files },
      { label: ["Sampah", "Trash"], href: ROUTES.filesTrash },
    ],
  },
]

const ACCOUNT: NavItem[] = [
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
      { label: ["Energy", "Energy"], href: ROUTES.settingsEnergy },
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
  const { setOpenMobile } = useWorkspaceNavigation()
  const { data: counts } = useItemNavigationCounts()
  const badges: Partial<Record<NavBadge, string | number>> = {
    today: counts?.today,
    reminders: counts?.reminders,
    tasks: counts?.tasks,
    plan: planName(user?.plan, locale),
  }
  return (
    <Stack h="100%" gap={0} className="workspace-sidebar-content">
      <Group h={56} px={18} className="workspace-sidebar-brand">
        <Text
          component={Link}
          href={ROUTES.landing}
          onClick={() => setOpenMobile(false)}
          className="workspace-wordmark"
        >
          Satsy
        </Text>
      </Group>
      <ScrollArea type="hover" flex={1} px={12} py={12}>
        <Stack gap={20}>
          {[
            { label: t("Pekerjaan", "Workspace"), items: WORK },
            { label: t("Akun", "Account"), items: ACCOUNT },
          ].map((group) => (
            <Box key={group.label}>
              <Text size="xs" fw={600} c="dimmed" px={14} mb={8}>
                {group.label}
              </Text>
              <Stack gap={3}>
                {group.items.map((item) => {
                  const activeChild = item.children
                    ?.filter(
                      (child) =>
                        pathname === child.href ||
                        pathname.startsWith(child.href + "/")
                    )
                    .sort((a, b) => b.href.length - a.href.length)[0]?.href
                  const active = item.children
                    ? !!activeChild
                    : !!item.href &&
                      (pathname === item.href ||
                        pathname.startsWith(item.href + "/"))
                  const Icon = item.icon
                  const value = item.badge ? badges[item.badge] : undefined
                  const rightSection =
                    value !== undefined ? (
                      <Badge
                        size="sm"
                        variant="light"
                        color={item.badge === "plan" ? "mint" : "warm"}
                      >
                        {typeof value === "number" && value > 99
                          ? "99+"
                          : value}
                      </Badge>
                    ) : undefined
                  const common = {
                    label: t(...item.label),
                    leftSection: <Icon size={17} strokeWidth={1.7} />,
                    active,
                    rightSection,
                    className: "workspace-nav-link",
                  }
                  return item.children ? (
                    <NavLink
                      key={item.label[0]}
                      {...common}
                      component="button"
                      type="button"
                      defaultOpened={active}
                      childrenOffset={28}
                    >
                      {item.children.map((child) => (
                        <NavLink
                          key={child.href}
                          component={Link}
                          href={child.href}
                          label={t(...child.label)}
                          active={activeChild === child.href}
                          aria-current={
                            activeChild === child.href ? "page" : undefined
                          }
                          onClick={() => setOpenMobile(false)}
                          className="workspace-nav-child"
                        />
                      ))}
                    </NavLink>
                  ) : (
                    <NavLink
                      key={item.label[0]}
                      {...common}
                      component={Link}
                      href={item.href ?? "#"}
                      disabled={!item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpenMobile(false)}
                    />
                  )
                })}
              </Stack>
            </Box>
          ))}
        </Stack>
      </ScrollArea>
      <Box p="md">
        <EnergyPill />
      </Box>
      <Divider />
      <DashboardUser />
    </Stack>
  )
}
