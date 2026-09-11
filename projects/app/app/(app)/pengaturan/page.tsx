import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { SettingsView } from "@/components/dashboard/settings-view"
import { Localized } from "@/components/localized"
import { getQueryClient } from "@/lib/query/client"
import {
  calendarConnectionQuery,
  channelsQuery,
  preferencesQuery,
} from "@/lib/query/options"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Pengaturan", "Settings")

export default async function Page() {
  const queryClient = getQueryClient()

  await Promise.all([
    queryClient.prefetchQuery(preferencesQuery()),
    queryClient.prefetchQuery(channelsQuery()),
    queryClient.prefetchQuery(calendarConnectionQuery()),
  ])

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">
          <Localized id="Pengaturan" en="Settings" />
        </h1>
      </header>
      <SettingsView />
    </HydrationBoundary>
  )
}
