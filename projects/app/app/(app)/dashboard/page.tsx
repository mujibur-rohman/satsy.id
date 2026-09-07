import { TodayView } from "@/components/dashboard/today-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Hari Ini", "Today")

export default function Page() {
  return <TodayView />
}
