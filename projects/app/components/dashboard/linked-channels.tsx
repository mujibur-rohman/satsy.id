"use client"

import { CheckIcon, TriangleAlertIcon } from "lucide-react"

import { Skeleton } from "@/components/mantine/primitives"
import { usePreferences } from "@/hooks/use-preferences"
import { useChannels } from "@/hooks/use-channels"
import type { Channel } from "@/lib/api/types"
import { useI18n } from "@/components/locale-provider"

const CHANNEL_LABELS: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  telegram: "Telegram",
}

export function LinkedChannels() {
  const { t } = useI18n()
  const preferences = usePreferences()
  const { data: channels, isPending, isError } = useChannels()

  if (isPending) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-5 w-32" />
      </div>
    )
  }

  if (isError) {
    return (
      <p className="flex items-start gap-2 text-caption text-destructive-text">
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
        {t(
          "Daftar kanal belum bisa diambil. Muat ulang halaman ini.",
          "Channels could not be loaded. Reload this page."
        )}
      </p>
    )
  }

  if (channels.length === 0) {
    return (
      <p className="text-body text-muted-foreground">
        {t(
          "Belum ada kanal tertaut. Satsy baru bisa dihubungi setelah Telegram atau WhatsApp disambungkan.",
          "No linked channels yet. Satsy becomes reachable after Telegram or WhatsApp is connected."
        )}
      </p>
    )
  }

  return (
    <ul className="flex flex-col gap-3">
      {channels.map((link) => (
        <li key={link.id} className="flex items-start gap-2">
          <CheckIcon
            className="mt-0.5 size-4 shrink-0 text-mint"
            aria-hidden="true"
          />
          <span className="flex flex-col">
            <span className="text-label text-foreground">
              {CHANNEL_LABELS[link.channel]} —{" "}
              {link.channel === preferences.data?.primaryChannel
                ? t("aktif", "active")
                : t("tertaut, tidak aktif", "linked, inactive")}
            </span>
            <span className="text-caption text-muted-foreground">
              {link.displayIdentity ??
                (link.channel === "telegram"
                  ? t(
                      "Username Telegram belum tersedia",
                      "Telegram username is not available yet"
                    )
                  : t(
                      "Nomor WhatsApp belum tersedia",
                      "WhatsApp number is not available yet"
                    ))}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}
