"use client"

import { useState } from "react"
import { ArrowDownLeftIcon, ArrowUpRightIcon, PlusIcon, WalletCardsIcon } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useI18n } from "@/components/locale-provider"
import { useFinance } from "@/hooks/use-finance"
import { useSession } from "@/hooks/use-session"

const categories = ["makanan", "transportasi", "hunian", "utilitas", "belanja", "hiburan", "kesehatan", "langganan", "lainnya"]
const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 })
const isoDate = (date: Date) => date.toISOString().slice(0, 10)

export function FinanceView() {
  const { t } = useI18n()
  const { user } = useSession()
  const now = new Date()
  const from = isoDate(new Date(now.getFullYear(), now.getMonth(), 1))
  const to = isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 1))
  const finance = useFinance(`${from}T00:00:00.000Z`, `${to}T00:00:00.000Z`)
  const [showTransaction, setShowTransaction] = useState(false)
  const [showBudget, setShowBudget] = useState(false)
  const [type, setType] = useState<"expense" | "income">("expense")
  const [amount, setAmount] = useState("")
  const [merchant, setMerchant] = useState("")
  const [category, setCategory] = useState("makanan")
  const [paymentSource, setPaymentSource] = useState("")
  const [budgetAmount, setBudgetAmount] = useState("")
  const [budgetCategory, setBudgetCategory] = useState("")
  const summary = finance.summary.data
  const transactions = finance.transactions.data ?? []
  const budgets = summary?.budgets ?? finance.budgets.data ?? []

  async function submitTransaction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amountIdr = Number(amount.replace(/\D/g, ""))
    if (!amountIdr) return toast.error(t("Masukkan nominal transaksi.", "Enter a transaction amount."))
    await finance.createTransaction.mutateAsync({ type, amountIdr, occurredAt: new Date().toISOString(), merchant: merchant || undefined, category, paymentSource: paymentSource || undefined })
    setAmount(""); setMerchant(""); setPaymentSource(""); setShowTransaction(false)
    toast.success(t("Transaksi tersimpan.", "Transaction saved."))
  }

  async function submitBudget(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const limitIdr = Number(budgetAmount.replace(/\D/g, ""))
    if (!limitIdr) return toast.error(t("Masukkan batas budget.", "Enter a budget limit."))
    await finance.createBudget.mutateAsync({ periodStart: from, periodEnd: to, limitIdr, category: budgetCategory || undefined })
    setBudgetAmount(""); setBudgetCategory(""); setShowBudget(false)
    toast.success(t("Budget dibuat.", "Budget created."))
  }

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex max-w-2xl flex-col gap-2">
          <Badge variant="secondary">{t("Ruang pribadi", "Personal workspace")}</Badge>
          <h1 className="text-h1">{t("Keuangan", "Finance")}</h1>
          <p className="text-muted-foreground">{t("Catat uang masuk dan keluar tanpa membuka aplikasi baru.", "Track money in and out without opening another app.")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setShowTransaction((value) => !value)}><PlusIcon data-icon="inline-start" />{t("Transaksi", "Transaction")}</Button>
          <Button variant="outline" onClick={() => setShowBudget((value) => !value)}>{t("Buat budget", "Create budget")}</Button>
        </div>
      </header>

      {showTransaction && <Card><CardHeader><CardTitle>{t("Transaksi baru", "New transaction")}</CardTitle><CardDescription>{t("Masukkan detail sederhana. Untuk struk, kirim fotonya lewat chat.", "Enter the essentials. For receipts, send the photo in chat.")}</CardDescription></CardHeader><CardContent><form onSubmit={submitTransaction}><FieldGroup className="grid gap-4 md:grid-cols-2"><Field><FieldLabel htmlFor="finance-type">{t("Jenis", "Type")}</FieldLabel><select id="finance-type" className="h-10 rounded-md border border-input bg-background px-3" value={type} onChange={(event) => setType(event.target.value as typeof type)}><option value="expense">{t("Pengeluaran", "Expense")}</option><option value="income">{t("Pemasukan", "Income")}</option></select></Field><Field><FieldLabel htmlFor="finance-amount">{t("Nominal (Rp)", "Amount (IDR)")}</FieldLabel><Input id="finance-amount" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="45000" required /></Field><Field><FieldLabel htmlFor="finance-merchant">{t("Merchant / keterangan", "Merchant / description")}</FieldLabel><Input id="finance-merchant" value={merchant} onChange={(event) => setMerchant(event.target.value)} placeholder="Makan siang" /></Field><Field><FieldLabel htmlFor="finance-category">{t("Kategori", "Category")}</FieldLabel><select id="finance-category" className="h-10 rounded-md border border-input bg-background px-3" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field><Field><FieldLabel htmlFor="finance-source">{t("Sumber pembayaran", "Payment source")}</FieldLabel><Input id="finance-source" value={paymentSource} onChange={(event) => setPaymentSource(event.target.value)} placeholder="GoPay" /></Field></FieldGroup><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setShowTransaction(false)}>{t("Batal", "Cancel")}</Button><Button type="submit" disabled={finance.createTransaction.isPending}>{t("Simpan transaksi", "Save transaction")}</Button></div></form></CardContent></Card>}

      {showBudget && <Card><CardHeader><CardTitle>{t("Budget bulan ini", "This month's budget")}</CardTitle><CardDescription>{t("Batas total atau satu kategori.", "Set a total or category limit.")}</CardDescription></CardHeader><CardContent><form onSubmit={submitBudget}><FieldGroup className="grid gap-4 md:grid-cols-2"><Field><FieldLabel htmlFor="budget-amount">{t("Batas (Rp)", "Limit (IDR)")}</FieldLabel><Input id="budget-amount" inputMode="numeric" value={budgetAmount} onChange={(event) => setBudgetAmount(event.target.value)} placeholder="2000000" required /></Field><Field><FieldLabel htmlFor="budget-category">{t("Kategori (opsional)", "Category (optional)")}</FieldLabel><select id="budget-category" className="h-10 rounded-md border border-input bg-background px-3" value={budgetCategory} onChange={(event) => setBudgetCategory(event.target.value)}><option value="">{t("Semua pengeluaran", "All expenses")}</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select><FieldDescription>{from} – {to}</FieldDescription></Field></FieldGroup><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setShowBudget(false)}>{t("Batal", "Cancel")}</Button><Button type="submit" disabled={finance.createBudget.isPending}>{t("Simpan budget", "Save budget")}</Button></div></form></CardContent></Card>}

      <div className="grid gap-4 md:grid-cols-3"><Metric title={t("Pemasukan", "Income")} value={summary?.income ?? 0} icon={<ArrowDownLeftIcon />} tone="success" /><Metric title={t("Pengeluaran", "Expenses")} value={summary?.expense ?? 0} icon={<ArrowUpRightIcon />} tone="danger" /><Metric title={t("Sisa", "Remaining")} value={(summary?.income ?? 0) - (summary?.expense ?? 0)} icon={<WalletCardsIcon />} tone="neutral" /></div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.8fr)]"><Card><CardHeader><CardTitle>{t("Transaksi terbaru", "Recent transactions")}</CardTitle><CardDescription>{t("Bulan ini · "+(user?.timezone ?? "Asia/Jakarta"), "This month · "+(user?.timezone ?? "Asia/Jakarta"))}</CardDescription></CardHeader><CardContent>{transactions.length ? <div className="flex flex-col divide-y">{transactions.slice(0, 12).map((transaction) => <div key={transaction.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="truncate font-medium">{transaction.merchant || transaction.description || transaction.category}</p><p className="text-xs text-muted-foreground">{transaction.category} {transaction.paymentSource ? `· ${transaction.paymentSource}` : ""}</p></div><div className="flex items-center gap-3"><span className={transaction.type === "income" ? "font-medium text-success-text" : "font-medium"}>{transaction.type === "income" ? "+" : "−"}{money.format(transaction.amountIdr)}</span><Button variant="ghost" size="sm" onClick={() => finance.deleteTransaction.mutate(transaction.id)}>{t("Hapus", "Delete")}</Button></div></div>)}</div> : <Empty><EmptyHeader><EmptyMedia variant="icon"><WalletCardsIcon /></EmptyMedia><EmptyTitle>{t("Belum ada transaksi", "No transactions yet")}</EmptyTitle><EmptyDescription>{t("Catat transaksi pertama untuk melihat pola pengeluaranmu.", "Add your first transaction to see your spending pattern.")}</EmptyDescription></EmptyHeader></Empty>}</CardContent></Card><div className="flex flex-col gap-6"><Card><CardHeader><CardTitle>{t("Budget", "Budgets")}</CardTitle><CardDescription>{t("Pantau batas bulan ini", "Track this month's limits")}</CardDescription></CardHeader><CardContent>{budgets.length ? <div className="flex flex-col gap-4">{budgets.map((budget) => { const spent = budget.spentIdr ?? 0; const percent = Math.min(100, Math.round((spent / budget.limitIdr) * 100)); return <div key={budget.id} className="flex flex-col gap-2"><div className="flex justify-between gap-3 text-sm"><span>{budget.category || t("Semua", "All")}</span><span>{money.format(spent)} / {money.format(budget.limitIdr)}</span></div><div className="h-2 overflow-hidden rounded-full bg-secondary"><div className={percent >= 100 ? "h-full bg-destructive" : "h-full bg-primary"} style={{ width: `${percent}%` }} /></div><span className="text-xs text-muted-foreground">{percent}%</span></div> })}</div> : <p className="text-sm text-muted-foreground">{t("Belum ada budget. Buat batas pertama untuk mulai memantau.", "No budgets yet. Create one to start tracking.")}</p>}</CardContent></Card><Card><CardHeader><CardTitle>{t("Kategori terbesar", "Top categories")}</CardTitle></CardHeader><CardContent>{summary?.categories.length ? <div className="flex flex-col gap-3">{summary.categories.map((item) => <div key={item.category} className="flex justify-between text-sm"><span>{item.category}</span><span className="font-medium">{money.format(item.amount)}</span></div>)}</div> : <p className="text-sm text-muted-foreground">{t("Belum ada data kategori.", "No category data yet.")}</p>}</CardContent></Card></div></div>
    </div>
  )
}

function Metric({ title, value, icon, tone }: { title: string; value: number; icon: React.ReactNode; tone: "success" | "danger" | "neutral" }) {
  return <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">{title}</p><p className="mt-2 text-2xl font-semibold">{money.format(value)}</p></div><span className={tone === "success" ? "rounded-full bg-success-tint p-3 text-success-text" : tone === "danger" ? "rounded-full bg-destructive/10 p-3 text-destructive" : "rounded-full bg-secondary p-3 text-muted-foreground"}>{icon}</span></CardContent></Card>
}
