import { ContactsView } from "@/components/dashboard/contacts-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Kontak", "Contacts")

export default function Page() {
  return <ContactsView />
}
