import { EventsView } from "@/components/dashboard/events-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Acara", "Events")

export default function Page() {
  return <EventsView />
}
