import { RemindersView } from "@/components/dashboard/reminders-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Pengingat", "Reminders")

export default function Page() {
  return <RemindersView />
}
