import type { Metadata } from "next"
import { RemindersView } from "@/components/dashboard/reminders-view"
export const metadata: Metadata = { title: "Pengingat" }
export default function Page() {
  return <RemindersView />
}
