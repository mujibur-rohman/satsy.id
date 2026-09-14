"use client"

import * as React from "react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useUpdatePreferences } from "@/hooks/use-preferences"
import { useSession } from "@/hooks/use-session"
import { useI18n } from "@/components/locale-provider"
import { savePublicLocale } from "@/lib/i18n-client"

export function PublicLanguageSwitcher({ className }: { className?: string }) {
  const { locale, t } = useI18n()
  const { user, isPending: sessionPending } = useSession()
  const updatePreferences = useUpdatePreferences()

  async function selectLocale(value: unknown) {
    const next = Array.isArray(value) ? value[0] : value
    if ((next !== "id-ID" && next !== "en-US") || next === locale) return

    if (user) {
      try {
        await updatePreferences.mutateAsync({ locale: next })
      } catch {
        return
      }
    }

    savePublicLocale(next)
    window.location.reload()
  }

  return (
    <ToggleGroup
      value={[locale]}
      onValueChange={selectLocale}
      variant="outline"
      size="sm"
      disabled={sessionPending || updatePreferences.isPending}
      aria-label={t("Pilih bahasa", "Choose language")}
      className={className}
    >
      <ToggleGroupItem value="id-ID" aria-label="ID - Bahasa Indonesia">
        ID
      </ToggleGroupItem>
      <ToggleGroupItem value="en-US" aria-label="EN - English">
        EN
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
