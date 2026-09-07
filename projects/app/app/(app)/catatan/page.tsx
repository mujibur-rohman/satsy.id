import { NotesView } from "@/components/dashboard/notes-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Catatan", "Notes")

export default function Page() {
  return <NotesView />
}
