import type { Metadata } from "next"

import { ContactsView } from "@/components/dashboard/contacts-view"

export const metadata: Metadata = { title: "Kontak" }

export default function Page() {
  return <ContactsView />
}
