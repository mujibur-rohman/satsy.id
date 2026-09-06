"use client"

import { CheckIcon, TriangleAlertIcon } from "lucide-react"

import { Skeleton } from "@/components/ui/skeleton"
import { useChannels } from "@/hooks/use-channels"
import type { Channel } from "@/lib/api/types"

const CHANNEL_LABELS: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  telegram: "Telegram",
}

export function LinkedChannels() {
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
        Daftar kanal belum bisa diambil. Muat ulang halaman ini.
      </p>
    )
  }

  if (channels.length === 0) {
    return (
      <p className="text-body text-muted-foreground">
        Belum ada kanal tertaut. Satsy baru bisa dihubungi setelah Telegram atau
        WhatsApp disambungkan.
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
              {CHANNEL_LABELS[link.channel]} tersambung
            </span>
            <span className="text-caption text-muted-foreground">
              {link.maskedIdentity}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}
