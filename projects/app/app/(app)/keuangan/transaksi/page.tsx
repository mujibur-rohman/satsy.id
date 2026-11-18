import { FinanceView } from "@/components/dashboard/finance-view"

export const metadata = { title: "Transaksi — Satsy" }

export default function Page() {
  return <FinanceView section="transactions" />
}
