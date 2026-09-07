"use client"

import { useI18n } from "@/components/locale-provider"

export function Localized({ id, en }: { id: string; en: string }) {
  const { t } = useI18n()
  return t(id, en)
}
