"use client"

import { useQuery } from "@tanstack/react-query"

import { channelsQuery } from "@/lib/query/options"

/**
 * `poll` dipakai layar serah-terima onboarding: penautannya terjadi di
 * Telegram, di luar jangkauan web, jadi satu-satunya cara tahu ia sudah
 * selesai adalah bertanya berkala.
 */
export function useChannels({
  poll,
  enabled = true,
}: { poll?: number | false; enabled?: boolean } = {}) {
  return useQuery({
    ...channelsQuery(),
    enabled,
    ...(poll === undefined ? {} : { refetchInterval: poll }),
  })
}
