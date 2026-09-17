"use client"

import { useState } from "react"
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  WalletCardsIcon,
} from "lucide-react"
import type { DateRange } from "react-day-picker"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  CompoundTabs,
  CompoundTabsContent,
  CompoundTabsList,
  CompoundTabsTrigger,
} from "@/components/ui/compound-tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useI18n } from "@/components/locale-provider"
import { useFinance } from "@/hooks/use-finance"
import { useSession } from "@/hooks/use-session"
import {
  DatePicker,
  dateToDay,
  dayToDate,
} from "@/components/dashboard/date-picker"
import type {
  CreateFinancialBudgetInput,
  CreateFinancialTransactionInput,
} from "@/lib/api/finance"
import type { FinancialBudget, FinancialTransaction } from "@/lib/api/types"
import {
  CompoundTooltip,
  CompoundTooltipContent,
  CompoundTooltipProvider,
  CompoundTooltipTrigger,
} from "@/components/ui/compound-tooltip"
import { FinanceReportCharts } from "./finance-report-charts"

const categories = [
  "makanan",
  "transportasi",
  "hunian",
  "utilitas",
  "belanja",
  "hiburan",
  "kesehatan",
  "langganan",
  "lainnya",
]
const money = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})
type Preset = "week" | "month" | "quarter" | "custom"

export function FinanceView() {
  const { t } = useI18n()
  const { user } = useSession()
  const [period, setPeriod] = useState(() => getPeriod("month"))
  const [preset, setPreset] = useState<Preset>("month")
  const [customFrom, setCustomFrom] = useState(period.from.slice(0, 10))
  const [customTo, setCustomTo] = useState(period.to.slice(0, 10))
  const finance = useFinance(period.from, period.to)
  const [transactionDialogOpen, setTransactionDialogOpen] = useState(false)
  const [budgetDialogOpen, setBudgetDialogOpen] = useState(false)
  const [editingTransaction, setEditingTransaction] =
    useState<FinancialTransaction | null>(null)
  const [editingBudget, setEditingBudget] = useState<FinancialBudget | null>(
    null
  )
  const summary = finance.summary.data
  const transactions = finance.transactions.data ?? []
  const budgets = summary?.budgets ?? finance.budgets.data ?? []
  const net = (summary?.income ?? 0) - (summary?.expense ?? 0)

  async function saveTransaction(input: CreateFinancialTransactionInput) {
    if (editingTransaction) {
      await finance.updateTransaction.mutateAsync({
        id: editingTransaction.id,
        input,
      })
    } else {
      await finance.createTransaction.mutateAsync(input)
    }
    setTransactionDialogOpen(false)
    setEditingTransaction(null)
    toast.success(t("Transaksi tersimpan.", "Transaction saved."))
  }

  async function saveBudget(input: CreateFinancialBudgetInput) {
    if (editingBudget) {
      await finance.updateBudget.mutateAsync({ id: editingBudget.id, input })
    } else {
      await finance.createBudget.mutateAsync(input)
    }
    setBudgetDialogOpen(false)
    setEditingBudget(null)
    toast.success(t("Budget tersimpan.", "Budget saved."))
  }

  function selectPreset(value: Exclude<Preset, "custom">) {
    const next = getPeriod(value)
    setPreset(value)
    setPeriod(next)
    setCustomFrom(next.from.slice(0, 10))
    setCustomTo(next.to.slice(0, 10))
  }

  function applyCustomRange() {
    if (!customFrom || !customTo || customTo < customFrom)
      return toast.error(t("Range tanggal tidak valid.", "Invalid date range."))
    setPreset("custom")
    setPeriod({
      from: `${customFrom}T00:00:00.000Z`,
      to: `${addDaysIso(customTo, 1)}T00:00:00.000Z`,
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex max-w-2xl flex-col gap-2">
          <Badge variant="light">
            {t("Ruang pribadi", "Personal workspace")}
          </Badge>
          <h1 className="text-h1">{t("Laporan keuangan", "Finance report")}</h1>
          <p className="text-muted-foreground">
            {t(
              "Lihat pola uang masuk, keluar, dan budget dalam satu tampilan.",
              "See income, spending, and budget patterns in one view."
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setEditingTransaction(null)
              setTransactionDialogOpen(true)
            }}
          >
            <PlusIcon data-icon="inline-start" />
            {t("Transaksi", "Transaction")}
          </Button>
          <Button
            variant="outlined"
            onClick={() => {
              setEditingBudget(null)
              setBudgetDialogOpen(true)
            }}
          >
            {t("Buat budget", "Create budget")}
          </Button>
          <Button
            variant="outlined"
            onClick={() => exportCsv(transactions)}
            disabled={!transactions.length}
          >
            <DownloadIcon data-icon="inline-start" />
            CSV
          </Button>
        </div>
      </header>

      <Card className="overflow-hidden">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
            {(["week", "month", "quarter"] as const).map((value) => (
              <Button
                key={value}
                size="sm"
                variant={preset === value ? "filled" : "text"}
                onClick={() => selectPreset(value)}
              >
                {value === "week"
                  ? t("Minggu ini", "This week")
                  : value === "month"
                    ? t("Bulan ini", "This month")
                    : t("3 bulan", "3 months")}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <FinanceDateRangePicker
              value={{ from: dayToDate(customFrom), to: dayToDate(customTo) }}
              onChange={(range) => {
                setCustomFrom(range?.from ? dateToDay(range.from) : "")
                setCustomTo(range?.to ? dateToDay(range.to) : "")
              }}
            />
            <Button
              size="sm"
              variant={preset === "custom" ? "filled" : "outlined"}
              onClick={applyCustomRange}
            >
              {t("Terapkan", "Apply")}
            </Button>
          </div>
          <span className="ml-auto text-xs text-muted-foreground">
            {formatRange(period.from, period.to)}
          </span>
        </CardContent>
      </Card>

      <TransactionDialog
        key={`transaction-${editingTransaction?.id ?? "new"}-${transactionDialogOpen}`}
        open={transactionDialogOpen}
        transaction={editingTransaction}
        onOpenChange={(open) => {
          setTransactionDialogOpen(open)
          if (!open) setEditingTransaction(null)
        }}
        onSubmit={saveTransaction}
        pending={
          finance.createTransaction.isPending ||
          finance.updateTransaction.isPending
        }
      />
      <BudgetDialog
        key={`budget-${editingBudget?.id ?? "new"}-${budgetDialogOpen}`}
        open={budgetDialogOpen}
        budget={editingBudget}
        onOpenChange={(open) => {
          setBudgetDialogOpen(open)
          if (!open) setEditingBudget(null)
        }}
        onSubmit={saveBudget}
        pending={
          finance.createBudget.isPending || finance.updateBudget.isPending
        }
      />

      <div className="grid gap-4 md:grid-cols-4">
        <Metric
          title={t("Pemasukan", "Income")}
          value={summary?.income ?? 0}
          icon={<ArrowDownLeftIcon />}
          tone="success"
        />
        <Metric
          title={t("Pengeluaran", "Expenses")}
          value={summary?.expense ?? 0}
          icon={<ArrowUpRightIcon />}
          tone="danger"
        />
        <Metric
          title={t("Saldo bersih", "Net balance")}
          value={net}
          icon={<WalletCardsIcon />}
          tone="neutral"
        />
        <Metric
          title={t("Transaksi", "Transactions")}
          value={summary?.transactionCount ?? 0}
          icon={<WalletCardsIcon />}
          tone="neutral"
          numeric
        />
      </div>

      {summary && (
        <Card>
          <CardContent className="p-5">
            <FinanceReportCharts summary={summary} />
          </CardContent>
        </Card>
      )}

      <CompoundTabs defaultValue="transactions" className="w-full">
        <CompoundTabsList>
          <CompoundTabsTrigger value="transactions">
            {t("Transaksi", "Transactions")}
          </CompoundTabsTrigger>
          <CompoundTabsTrigger value="budgets">
            {t("Budget", "Budgets")}
          </CompoundTabsTrigger>
        </CompoundTabsList>
        <CompoundTabsContent value="transactions">
          <Card>
            <CardHeader>
              <CardTitle>
                {t(
                  "Transaksi pada periode aktif",
                  "Transactions in active period"
                )}
              </CardTitle>
              <CardDescription>
                {formatRange(period.from, period.to)} ·{" "}
                {user?.timezone ?? "Asia/Jakarta"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TransactionTable
                transactions={transactions}
                onEdit={(transaction) => {
                  setEditingTransaction(transaction)
                  setTransactionDialogOpen(true)
                }}
                onDelete={(id) => finance.deleteTransaction.mutate(id)}
              />
            </CardContent>
          </Card>
        </CompoundTabsContent>
        <CompoundTabsContent value="budgets">
          <div className="grid gap-4 md:grid-cols-2">
            {budgets.length ? (
              budgets.map((budget) => {
                const spent = budget.spentIdr ?? 0
                const percent = Math.min(
                  100,
                  Math.round((spent / budget.limitIdr) * 100)
                )
                return (
                  <Card key={budget.id}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <CardTitle>
                            {budget.category ||
                              t("Semua pengeluaran", "All expenses")}
                          </CardTitle>
                          <CardDescription>
                            {formatDateOnly(budget.periodStart)} –{" "}
                            {formatDateOnly(budget.periodEnd)}
                          </CardDescription>
                        </div>
                        <div className="flex gap-1">
                          <CompoundTooltipProvider>
                            <CompoundTooltip>
                              <CompoundTooltipTrigger asChild>
                                <Button
                                  variant="text"
                                  iconOnly
                                  size="sm"
                                  aria-label="Edit budget"
                                  onClick={() => {
                                    setEditingBudget(budget)
                                    setBudgetDialogOpen(true)
                                  }}
                                >
                                  <PencilIcon />
                                </Button>
                              </CompoundTooltipTrigger>
                              <CompoundTooltipContent>
                                Edit budget
                              </CompoundTooltipContent>
                            </CompoundTooltip>
                            <CompoundTooltip>
                              <CompoundTooltipTrigger asChild>
                                <Button
                                  variant="text"
                                  iconOnly
                                  size="sm"
                                  aria-label="Hapus budget"
                                  onClick={() =>
                                    finance.deleteBudget.mutate(budget.id)
                                  }
                                >
                                  <Trash2Icon />
                                </Button>
                              </CompoundTooltipTrigger>
                              <CompoundTooltipContent>
                                Hapus budget
                              </CompoundTooltipContent>
                            </CompoundTooltip>
                          </CompoundTooltipProvider>
                        </div>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {money.format(spent)} / {money.format(budget.limitIdr)}
                      </p>
                    </CardHeader>
                    <CardContent>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className={
                            percent >= 100
                              ? "h-full bg-destructive"
                              : "h-full bg-success"
                          }
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {percent}% terpakai
                      </p>
                    </CardContent>
                  </Card>
                )
              })
            ) : (
              <Card>
                <CardContent className="p-6 text-sm text-muted-foreground">
                  Belum ada budget pada periode ini.
                </CardContent>
              </Card>
            )}
          </div>
        </CompoundTabsContent>
      </CompoundTabs>
    </div>
  )
}

function Metric({
  title,
  value,
  icon,
  tone,
  numeric = false,
}: {
  title: string
  value: number
  icon: React.ReactNode
  tone: "success" | "danger" | "neutral"
  numeric?: boolean
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p data-numeric className="mt-2 text-2xl font-semibold">
            {numeric ? value : money.format(value)}
          </p>
        </div>
        <span
          className={
            tone === "success"
              ? "rounded-full bg-success-tint p-3 text-success-text"
              : tone === "danger"
                ? "rounded-full bg-destructive/10 p-3 text-destructive"
                : "rounded-full bg-secondary p-3 text-muted-foreground"
          }
        >
          {icon}
        </span>
      </CardContent>
    </Card>
  )
}

function TransactionTable({
  transactions,
  onEdit,
  onDelete,
}: {
  transactions: FinancialTransaction[]
  onEdit: (transaction: FinancialTransaction) => void
  onDelete: (id: string) => void
}) {
  if (!transactions.length)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <WalletCardsIcon />
          </EmptyMedia>
          <EmptyTitle>Belum ada transaksi</EmptyTitle>
          <EmptyDescription>
            Catat transaksi untuk melihat laporan periode ini.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Tanggal</TableHead>
          <TableHead>Keterangan</TableHead>
          <TableHead>Kategori</TableHead>
          <TableHead>Jenis</TableHead>
          <TableHead className="text-right">Nominal</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {transactions.map((transaction) => (
          <TableRow key={transaction.id}>
            <TableCell>
              {new Intl.DateTimeFormat("id-ID", {
                day: "numeric",
                month: "short",
                year: "numeric",
              }).format(new Date(transaction.occurredAt))}
            </TableCell>
            <TableCell>
              <div className="font-medium">
                {transaction.merchant ||
                  transaction.description ||
                  transaction.category}
              </div>
              <div className="text-xs text-muted-foreground">
                {transaction.paymentSource || "Tanpa sumber"}
              </div>
            </TableCell>
            <TableCell>{transaction.category}</TableCell>
            <TableCell>
              <span
                className={
                  transaction.type === "income"
                    ? "text-success-text"
                    : "text-destructive-text"
                }
              >
                {transaction.type === "income" ? "Pemasukan" : "Pengeluaran"}
              </span>
            </TableCell>
            <TableCell className="text-right font-medium">
              {transaction.type === "income" ? "+" : "−"}
              {money.format(transaction.amountIdr)}
            </TableCell>
            <TableCell className="text-right">
              <CompoundTooltipProvider>
                <div className="flex justify-end gap-1">
                  <CompoundTooltip>
                    <CompoundTooltipTrigger asChild>
                      <Button
                        variant="text"
                        iconOnly
                        size="sm"
                        aria-label="Edit transaksi"
                        onClick={() => onEdit(transaction)}
                      >
                        <PencilIcon />
                      </Button>
                    </CompoundTooltipTrigger>
                    <CompoundTooltipContent>
                      Edit transaksi
                    </CompoundTooltipContent>
                  </CompoundTooltip>
                  <CompoundTooltip>
                    <CompoundTooltipTrigger asChild>
                      <Button
                        variant="text"
                        iconOnly
                        size="sm"
                        aria-label="Hapus transaksi"
                        onClick={() => onDelete(transaction.id)}
                      >
                        <Trash2Icon />
                      </Button>
                    </CompoundTooltipTrigger>
                    <CompoundTooltipContent>
                      Hapus transaksi
                    </CompoundTooltipContent>
                  </CompoundTooltip>
                </div>
              </CompoundTooltipProvider>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function FinanceDateRangePicker({
  value,
  onChange,
}: {
  value?: DateRange
  onChange: (range: DateRange | undefined) => void
}) {
  const label =
    value?.from && value?.to
      ? `${formatDateOnly(dateToDay(value.from))} – ${formatDateOnly(dateToDay(value.to))}`
      : "Pilih rentang tanggal"
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outlined"
            className="min-h-10 min-w-[250px] justify-between font-normal"
          />
        }
      >
        <span className="truncate">{label}</span>
        <CalendarIcon data-icon="inline-end" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="range"
          numberOfMonths={2}
          selected={value}
          onSelect={(range) => onChange(range as DateRange | undefined)}
        />
      </PopoverContent>
    </Popover>
  )
}

function TransactionDialog({
  open,
  transaction,
  onOpenChange,
  onSubmit,
  pending,
}: {
  open: boolean
  transaction: FinancialTransaction | null
  onOpenChange: (open: boolean) => void
  onSubmit: (input: CreateFinancialTransactionInput) => Promise<void>
  pending: boolean
}) {
  const { t } = useI18n()
  const [type, setType] = useState<"expense" | "income">(
    transaction?.type ?? "expense"
  )
  const [amount, setAmount] = useState(
    transaction ? String(transaction.amountIdr) : ""
  )
  const [occurredOn, setOccurredOn] = useState(
    transaction
      ? dateToDay(new Date(transaction.occurredAt))
      : dateToDay(new Date())
  )
  const [merchant, setMerchant] = useState(transaction?.merchant ?? "")
  const [category, setCategory] = useState(transaction?.category ?? "makanan")
  const [paymentSource, setPaymentSource] = useState(
    transaction?.paymentSource ?? ""
  )

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amountIdr = Number(amount.replace(/\D/g, ""))
    if (!amountIdr || !occurredOn)
      return toast.error(
        t("Lengkapi tanggal dan nominal transaksi.", "Enter a date and amount.")
      )
    await onSubmit({
      type,
      amountIdr,
      occurredAt: new Date(`${occurredOn}T12:00:00`).toISOString(),
      merchant: merchant || undefined,
      category,
      paymentSource: paymentSource || undefined,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {transaction
              ? t("Edit transaksi", "Edit transaction")
              : t("Transaksi baru", "New transaction")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Perbarui detail agar laporan tetap akurat.",
              "Update the details to keep your report accurate."
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit}>
          <FieldGroup className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel>{t("Jenis", "Type")}</FieldLabel>
              <Select
                value={type}
                onValueChange={(value) =>
                  value && setType(value as typeof type)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">
                    {t("Pengeluaran", "Expense")}
                  </SelectItem>
                  <SelectItem value="income">
                    {t("Pemasukan", "Income")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="finance-amount">
                {t("Nominal (Rp)", "Amount (IDR)")}
              </FieldLabel>
              <Input
                id="finance-amount"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </Field>
            <Field>
              <FieldLabel>{t("Tanggal", "Date")}</FieldLabel>
              <DatePicker value={occurredOn} onChange={setOccurredOn} />
            </Field>
            <Field>
              <FieldLabel>{t("Kategori", "Category")}</FieldLabel>
              <Select
                value={category}
                onValueChange={(value) => value && setCategory(value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="finance-merchant">
                {t("Merchant / keterangan", "Merchant / description")}
              </FieldLabel>
              <Input
                id="finance-merchant"
                value={merchant}
                onChange={(event) => setMerchant(event.target.value)}
                placeholder="Makan siang"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="finance-source">
                {t("Sumber pembayaran", "Payment source")}
              </FieldLabel>
              <Input
                id="finance-source"
                value={paymentSource}
                onChange={(event) => setPaymentSource(event.target.value)}
                placeholder="GoPay"
              />
            </Field>
          </FieldGroup>
          <DialogFooter className="mt-5">
            <Button
              type="button"
              variant="text"
              onClick={() => onOpenChange(false)}
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {t("Simpan", "Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function BudgetDialog({
  open,
  budget,
  onOpenChange,
  onSubmit,
  pending,
}: {
  open: boolean
  budget: FinancialBudget | null
  onOpenChange: (open: boolean) => void
  onSubmit: (input: CreateFinancialBudgetInput) => Promise<void>
  pending: boolean
}) {
  const { t } = useI18n()
  const [amount, setAmount] = useState(budget ? String(budget.limitIdr) : "")
  const [category, setCategory] = useState(budget?.category ?? "")
  const [range, setRange] = useState<DateRange | undefined>(
    budget
      ? { from: dayToDate(budget.periodStart), to: dayToDate(budget.periodEnd) }
      : currentMonthRange()
  )
  BudgetDialog
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const limitIdr = Number(amount.replace(/\D/g, ""))
    if (!limitIdr || !range?.from || !range.to)
      return toast.error(
        t(
          "Lengkapi nominal dan rentang budget.",
          "Enter a limit and date range."
        )
      )
    await onSubmit({
      periodStart: dateToDay(range.from),
      periodEnd: dateToDay(range.to),
      limitIdr,
      category: category || undefined,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {budget
              ? t("Edit budget", "Edit budget")
              : t("Budget baru", "New budget")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Tentukan batas pengeluaran dan periode berlakunya.",
              "Set a spending limit and its active period."
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit}>
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="budget-amount">
                {t("Batas (Rp)", "Limit (IDR)")}
              </FieldLabel>
              <Input
                id="budget-amount"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="2000000"
                required
              />
            </Field>
            <Field>
              <FieldLabel>{t("Periode budget", "Budget period")}</FieldLabel>
              <FinanceDateRangePicker value={range} onChange={setRange} />
              <FieldDescription>
                {t(
                  "Pengeluaran pada rentang ini akan dibandingkan dengan batas budget.",
                  "Spending in this range will be compared with the budget limit."
                )}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel>
                {t("Kategori (opsional)", "Category (optional)")}
              </FieldLabel>
              <Select
                value={category || "all"}
                onValueChange={(value) =>
                  value && setCategory(value === "all" ? "" : value)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("Semua pengeluaran", "All expenses")}
                  </SelectItem>
                  {categories.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>
          <DialogFooter className="mt-5">
            <Button
              type="button"
              variant="text"
              onClick={() => onOpenChange(false)}
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {t("Simpan budget", "Save budget")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function getPeriod(value: Exclude<Preset, "custom">) {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (value === "week") {
    const mondayOffset = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - mondayOffset)
  } else if (value === "month") start.setDate(1)
  else start.setMonth(start.getMonth() - 2, 1)
  const end =
    value === "week"
      ? new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7)
      : value === "month"
        ? new Date(start.getFullYear(), start.getMonth() + 1, 1)
        : new Date(start.getFullYear(), start.getMonth() + 3, 1)
  return { from: start.toISOString(), to: end.toISOString() }
}

function currentMonthRange(): DateRange {
  const now = new Date()
  return {
    from: new Date(now.getFullYear(), now.getMonth(), 1),
    to: new Date(now.getFullYear(), now.getMonth() + 1, 0),
  }
}

function formatDateOnly(value: string) {
  const date = dayToDate(value)
  return date
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date)
    : value
}

function addDaysIso(date: string, amount: number) {
  const result = new Date(`${date}T00:00:00.000Z`)
  result.setUTCDate(result.getUTCDate() + amount)
  return result.toISOString().slice(0, 10)
}

function formatRange(from: string, to: string) {
  const end = new Date(to)
  end.setDate(end.getDate() - 1)
  return `${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(from))} – ${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(end)}`
}

function exportCsv(rows: FinancialTransaction[]) {
  const header = [
    "tanggal",
    "jenis",
    "nominal_idr",
    "merchant_keterangan",
    "kategori",
    "sumber_pembayaran",
    "status",
  ]
  const escape = (value: unknown) =>
    `"${String(value ?? "").replaceAll('"', '""')}"`
  const lines = rows.map((row) =>
    [
      row.occurredAt,
      row.type,
      row.amountIdr,
      row.merchant || row.description || "",
      row.category,
      row.paymentSource || "",
      row.status,
    ]
      .map(escape)
      .join(",")
  )
  const blob = new Blob([[header.map(escape).join(","), ...lines].join("\n")], {
    type: "text/csv;charset=utf-8",
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = `satsy-keuangan-${new Date().toISOString().slice(0, 10)}.csv`
  anchor.click()
  URL.revokeObjectURL(url)
}
