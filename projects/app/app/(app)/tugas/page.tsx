import type { Metadata } from "next"

import { TasksView } from "@/components/dashboard/tasks-view"

export const metadata: Metadata = { title: "Manajemen Tugas" }

export default function Page() {
  return <TasksView />
}
