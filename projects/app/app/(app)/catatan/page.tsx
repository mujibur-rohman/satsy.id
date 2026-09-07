import type { Metadata } from "next"

import { NotesView } from "@/components/dashboard/notes-view"

export const metadata: Metadata = { title: "Catatan" }

export default function Page() {
  return <NotesView />
}
