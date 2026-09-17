import { FinanceView } from "@/components/dashboard/finance-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () => localizedAccountMetadata("Keuangan", "Finance")

export default function Page() {
  return <FinanceView />
}
