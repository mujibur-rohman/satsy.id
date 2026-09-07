import { TasksView } from "@/components/dashboard/tasks-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Manajemen Tugas", "Tasks")

export default function Page() {
  return <TasksView />
}
