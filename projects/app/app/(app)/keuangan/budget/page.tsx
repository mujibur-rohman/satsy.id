import { FinanceView } from "@/components/dashboard/finance-view"

export const metadata = { title: "Budget — Satsy" }

export default function Page() {
  return <FinanceView section="budgets" />
}
