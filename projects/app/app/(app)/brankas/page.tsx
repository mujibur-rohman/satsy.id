import { VaultView } from "@/components/dashboard/vault-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Brankas", "Vault")

export default function Page() {
  return <VaultView />
}
