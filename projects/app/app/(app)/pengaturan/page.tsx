import type { Metadata } from "next"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { SettingsView } from "@/components/dashboard/settings-view"
import { getQueryClient } from "@/lib/query/client"
import { channelsQuery, preferencesQuery } from "@/lib/query/options"

export const metadata: Metadata = { title: "Pengaturan" }

export default async function Page() {
  const queryClient = getQueryClient()

  await Promise.all([
    queryClient.prefetchQuery(preferencesQuery()),
    queryClient.prefetchQuery(channelsQuery()),
  ])

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">Pengaturan</h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          Atur cara Satsy berbicara, membaca waktu, dan mengirim pengingat.
        </p>
      </header>
      <SettingsView />
    </HydrationBoundary>
  )
}
