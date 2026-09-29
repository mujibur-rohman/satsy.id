"use client"

import { useSyncExternalStore } from "react"
import { MoonIcon, SunIcon } from "lucide-react"
import { useTheme } from "next-themes"

import { useI18n } from "@/components/locale-provider"

const subscribe = () => () => {}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const { t } = useI18n()
  const mounted = useSyncExternalStore(subscribe, () => true, () => false)

  const isDark = mounted && resolvedTheme === "dark"
  const label = isDark
    ? t("Aktifkan mode terang", "Switch to light mode")
    : t("Aktifkan mode gelap", "Switch to dark mode")

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={!mounted}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default"
    >
      {isDark ? (
        <SunIcon className="size-4.5" aria-hidden="true" />
      ) : (
        <MoonIcon className="size-4.5" aria-hidden="true" />
      )}
    </button>
  )
}
