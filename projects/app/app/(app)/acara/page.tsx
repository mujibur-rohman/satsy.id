import type { Metadata } from "next"

import { EventsView } from "@/components/dashboard/events-view"

export const metadata: Metadata = { title: "Acara" }

export default function Page() {
  return <EventsView />
}
