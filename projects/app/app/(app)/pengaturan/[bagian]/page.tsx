import { UI_FEATURES } from "@/lib/ui-features"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"
import { notFound, redirect } from "next/navigation"

import { SettingsNavigation } from "@/components/dashboard/settings-navigation"
import { SettingsEnergyView } from "@/components/dashboard/settings-energy-view"
import { SettingsGroupsView } from "@/components/dashboard/settings-groups-view"
import {
  SettingsView,
  type SettingsGroup,
} from "@/components/dashboard/settings-view"
import { Localized } from "@/components/localized"
import { localizedAccountMetadata } from "@/lib/metadata"
import { getQueryClient } from "@/lib/query/client"
import { ROUTES } from "@/lib/routes"
import {
  calendarConnectionQuery,
  channelsQuery,
  energyQuery,
  preferencesQuery,
} from "@/lib/query/options"

const GROUPS = {
  akun: {
    group: "account",
    title: ["Akun", "Account"],
    description: [
      "Kelola identitas yang dipakai Satsy untuk mengenali kamu.",
      "Manage the identity Satsy uses to recognize you.",
    ],
  },
  preferensi: {
    group: "preferences",
    title: ["Preferensi Satsy", "Satsy preferences"],
    description: [
      "Atur zona waktu, pengingat, dan bahasa Satsy.",
      "Set Satsy's timezone, reminders, and language.",
    ],
  },
  koneksi: {
    group: "connections",
    title: ["Koneksi & Grup", "Connections & Groups"],
    description: [
      "Kelola kanal chat, layanan, dan grup yang terhubung ke akunmu.",
      "Manage chat channels, services, and groups connected to your account.",
    ],
  },
  energy: {
    group: "energy",
    title: ["Energy", "Energy"],
    description: [
      "Pantau sisa energy dan jadwal isi ulang akunmu.",
      "Track your remaining energy and refill schedule.",
    ],
  },
  grup: {
    group: "groups",
    title: ["Grup", "Groups"],
    description: [
      "Hubungkan Satsy ke grup Telegram dan lihat item milik grupmu.",
      "Connect Satsy to Telegram groups and review their shared items.",
    ],
  },
} as const

type SettingsSlug = keyof typeof GROUPS

function isSettingsSlug(value: string): value is SettingsSlug {
  return value in GROUPS
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ bagian: string }>
}) {
  const { bagian } = await params
  if (!isSettingsSlug(bagian)) {
    return localizedAccountMetadata("Pengaturan", "Settings")
  }

  const [id, en] = GROUPS[bagian].title
  return localizedAccountMetadata(id, en)
}

export default async function Page({
  params,
}: {
  params: Promise<{ bagian: string }>
}) {
  const { bagian } = await params
  if (!isSettingsSlug(bagian)) notFound()
  if (bagian === "grup") redirect(ROUTES.settingsConnections)

  const config = GROUPS[bagian]
  const queryClient = getQueryClient()

  if (config.group === "preferences") {
    await queryClient.prefetchQuery(preferencesQuery())
  }
  if (config.group === "connections") {
    await Promise.all([
      queryClient.prefetchQuery(preferencesQuery()),
      queryClient.prefetchQuery(channelsQuery()),
      ...(UI_FEATURES.googleCalendar
        ? [queryClient.prefetchQuery(calendarConnectionQuery())]
        : []),
    ])
  }
  if (config.group === "energy") {
    await queryClient.prefetchQuery(energyQuery())
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">
          <Localized id={config.title[0]} en={config.title[1]} />
        </h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          <Localized id={config.description[0]} en={config.description[1]} />
        </p>
      </header>

      <SettingsNavigation />

      {config.group === "energy" ? (
        <SettingsEnergyView />
      ) : config.group === "connections" ? (
        <div className="flex flex-col gap-8">
          <SettingsView group="connections" />
          <SettingsGroupsView />
        </div>
      ) : (
        <SettingsView group={config.group satisfies SettingsGroup} />
      )}
    </HydrationBoundary>
  )
}
