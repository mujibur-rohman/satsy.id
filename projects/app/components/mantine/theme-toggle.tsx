"use client"

import { useSyncExternalStore } from "react"
import { ActionIcon, Tooltip } from "@mantine/core"
import { MoonIcon, SunIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { useI18n } from "@/components/locale-provider"

const subscribe = () => () => {}

export function ProductThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const { t } = useI18n()
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
  const dark = mounted && resolvedTheme === "dark"
  const label = dark
    ? t("Aktifkan mode terang", "Switch to light mode")
    : t("Aktifkan mode gelap", "Switch to dark mode")
  return (
    <Tooltip label={label}>
      <ActionIcon
        variant="subtle"
        color="warm"
        disabled={!mounted}
        aria-label={label}
        onClick={() => setTheme(dark ? "light" : "dark")}
      >
        {dark ? <SunIcon size={17} /> : <MoonIcon size={17} />}
      </ActionIcon>
    </Tooltip>
  )
}
