import type { Metadata } from "next"

import { VaultView } from "@/components/dashboard/vault-view"

export const metadata: Metadata = { title: "Brankas" }

export default function Page() {
  return <VaultView />
}
