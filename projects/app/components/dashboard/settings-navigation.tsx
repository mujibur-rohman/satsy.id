"use client"

import Link from "@/components/app-link"
import { UnstyledButton } from "@mantine/core"
import { usePathname } from "next/navigation"
import { useI18n } from "@/components/locale-provider"
import { ROUTES } from "@/lib/routes"

export function SettingsNavigation() {
  const pathname = usePathname()
  const { t } = useI18n()
  const links = [
    { href: ROUTES.settings, label: t("Akun", "Account") },
    { href: ROUTES.settingsPreferences, label: t("Preferensi", "Preferences") },
    { href: ROUTES.settingsConnections, label: t("Koneksi", "Connections") },
    { href: ROUTES.settingsEnergy, label: "Energy" },
    { href: ROUTES.privacy, label: t("Data & privasi", "Data & privacy") },
  ]
  return (
    <nav
      className="workspace-settings-nav"
      aria-label={t("Bagian pengaturan", "Settings sections")}
    >
      {links.map(({ href, label }) => (
        <UnstyledButton
          component={Link}
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
        >
          {label}
        </UnstyledButton>
      ))}
    </nav>
  )
}
