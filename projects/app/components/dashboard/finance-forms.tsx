"use client"

import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useI18n } from "@/components/locale-provider"
import { inputToUtc, localInput } from "@/lib/agenda"
import { financeRange, parseFinanceAmount } from "@/lib/finance"
import { messageForUser } from "@/lib/api/error"
import type {
  CreateFinancialBudgetInput,
  CreateFinancialTransactionInput,
} from "@/lib/api/finance"
import type {
  FinancialBudget,
  FinancialTransaction,
  FinancialStatus,
  FinancialType,
} from "@/lib/api/types"

export function FinanceSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: [string, string][]
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <Field className="w-auto min-w-36">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        items={options.map(([value, label]) => ({ value, label }))}
        value={value}
        onValueChange={(next) => {
          if (next !== null) onChange(next)
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map(([value, text]) => (
              <SelectItem key={value} value={value}>
                {text}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}

export function FinanceTransactionDialog({
  transaction,
  categories,
  timezone,
  pending,
  onClose,
  onSave,
}: {
  transaction: FinancialTransaction | null
  categories: string[]
  timezone: string
  pending: boolean
  onClose: () => void
  onSave: (input: CreateFinancialTransactionInput) => Promise<void>
}) {
  const { t } = useI18n()
  const [type, setType] = useState<FinancialType>(
    transaction?.type ?? "expense"
  )
  const [amount, setAmount] = useState(
    transaction ? String(transaction.amountIdr) : ""
  )
  const originalDay = localInput(
    transaction ? new Date(transaction.occurredAt) : new Date(),
    timezone
  ).slice(0, 10)
  const [day, setDay] = useState(originalDay)
  const [merchant, setMerchant] = useState(transaction?.merchant ?? "")
  const [description, setDescription] = useState(transaction?.description ?? "")
  const [category, setCategory] = useState(transaction?.category ?? "lainnya")
  const [source, setSource] = useState(transaction?.paymentSource ?? "")
  const [status, setStatus] = useState<FinancialStatus>(
    transaction?.status ?? "confirmed"
  )
  const [error, setError] = useState("")
  const categoryOptions = [...new Set([category, ...categories])].map(
    (value): [string, string] => [value, value]
  )

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const amountIdr = parseFinanceAmount(amount)
    if (!amountIdr || !day)
      return setError(
        t(
          "Isi tanggal dan nominal rupiah bulat yang valid (1–2.147.483.647).",
          "Enter a date and a valid whole rupiah amount (1–2,147,483,647)."
        )
      )
    setError("")
    try {
      await onSave({
        type,
        amountIdr,
        occurredAt:
          transaction && day === originalDay
            ? transaction.occurredAt
            : inputToUtc(`${day}T12:00`, timezone),
        merchant,
        description,
        category,
        paymentSource: source,
        status,
      })
    } catch (error) {
      setError(messageForUser(error))
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {transaction?.status === "needs_review"
              ? t("Periksa transaksi", "Review transaction")
              : transaction
                ? t("Edit transaksi", "Edit transaction")
                : t("Catat transaksi", "Add transaction")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Periksa nominal, tanggal, dan kategori sebelum mengonfirmasi. Transfer antar akun sendiri tidak perlu dicatat sebagai pengeluaran.",
              "Check the amount, date and category before confirming. Transfers between your own accounts are not expenses."
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <FieldGroup>
            <FinanceSelect
              label={t("Jenis", "Type")}
              value={type}
              onChange={(value) => setType(value as FinancialType)}
              options={[
                ["expense", t("Pengeluaran", "Expense")],
                ["income", t("Pemasukan", "Income")],
              ]}
            />
            <Field data-invalid={!!error || undefined}>
              <FieldLabel htmlFor="finance-amount">
                {t("Nominal (Rp)", "Amount (IDR)")}
              </FieldLabel>
              <Input
                id="finance-amount"
                inputMode="numeric"
                autoFocus
                required
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="35.000"
                aria-invalid={!!error}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="finance-day">
                {t("Tanggal", "Date")} · {timezone}
              </FieldLabel>
              <Input
                id="finance-day"
                type="date"
                required
                value={day}
                onChange={(event) => setDay(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="finance-merchant">
                {t("Merchant / judul", "Merchant / title")}
              </FieldLabel>
              <Input
                id="finance-merchant"
                value={merchant}
                onChange={(event) => setMerchant(event.target.value)}
                maxLength={80}
                placeholder={t("Makan siang", "Lunch")}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="finance-description">
                {t("Catatan", "Notes")}
              </FieldLabel>
              <Input
                id="finance-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
              />
            </Field>
            <FinanceSelect
              label={t("Kategori", "Category")}
              value={category}
              onChange={setCategory}
              options={categoryOptions}
            />
            <Field>
              <FieldLabel htmlFor="finance-source">
                {t("Sumber pembayaran", "Payment source")}
              </FieldLabel>
              <Input
                id="finance-source"
                value={source}
                onChange={(event) => setSource(event.target.value)}
                maxLength={80}
                placeholder="GoPay, BCA, tunai"
              />
            </Field>
            <FinanceSelect
              label="Status"
              value={status}
              onChange={(value) => setStatus(value as FinancialStatus)}
              options={[
                ["confirmed", t("Terkonfirmasi", "Confirmed")],
                ["needs_review", t("Perlu dicek", "Needs review")],
              ]}
            />
            <FieldDescription>
              {t(
                "Hanya transaksi terkonfirmasi yang dihitung dalam laporan dan budget.",
                "Only confirmed transactions count toward reports and budgets."
              )}
            </FieldDescription>
          </FieldGroup>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="text"
              disabled={pending}
              onClick={onClose}
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending
                ? t("Menyimpan…", "Saving…")
                : t("Simpan transaksi", "Save transaction")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function FinanceBudgetDialog({
  budget,
  categories,
  timezone,
  pending,
  onClose,
  onSave,
}: {
  budget: FinancialBudget | null
  categories: string[]
  timezone: string
  pending: boolean
  onClose: () => void
  onSave: (input: CreateFinancialBudgetInput) => Promise<void>
}) {
  const { t } = useI18n()
  const [amount, setAmount] = useState(budget ? String(budget.limitIdr) : "")
  const [category, setCategory] = useState(budget?.category ?? "all")
  const [range, setRange] = useState(
    budget
      ? {
          from: budget.templateStart ?? budget.periodStart,
          to: budget.templateEnd ?? budget.periodEnd,
        }
      : financeRange("month", timezone)
  )
  const [repeat, setRepeat] = useState(budget?.repeatMonthly ?? false)
  const [error, setError] = useState("")

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const limitIdr = parseFinanceAmount(amount)
    if (!limitIdr || !range.from || !range.to || range.to < range.from)
      return setError(
        t(
          "Periksa nominal dan rentang tanggal budget.",
          "Check the budget amount and dates."
        )
      )
    setError("")
    try {
      await onSave({
        limitIdr,
        category: category === "all" ? "" : category,
        periodStart: range.from,
        periodEnd: range.to,
        repeatMonthly: repeat,
      })
    } catch (error) {
      setError(messageForUser(error))
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {budget
              ? t("Edit budget", "Edit budget")
              : t("Buat budget", "Create budget")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Tentukan batas yang nyaman untuk pengeluaranmu.",
              "Set a comfortable spending limit."
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <FieldGroup>
            <Field data-invalid={!!error || undefined}>
              <FieldLabel htmlFor="budget-amount">
                {t("Batas pengeluaran (Rp)", "Spending limit (IDR)")}
              </FieldLabel>
              <Input
                id="budget-amount"
                autoFocus
                inputMode="numeric"
                required
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="2.000.000"
                aria-invalid={!!error}
              />
            </Field>
            <FinanceSelect
              label={t("Kategori", "Category")}
              value={category}
              onChange={setCategory}
              options={[
                ["all", t("Total pengeluaran", "Total spending")],
                ...[
                  ...new Set([
                    ...categories,
                    ...(category !== "all" ? [category] : []),
                  ]),
                ].map((value): [string, string] => [value, value]),
              ]}
            />
            <Field>
              <FieldLabel htmlFor="budget-from">
                {t("Mulai", "Start")}
              </FieldLabel>
              <Input
                id="budget-from"
                type="date"
                required
                value={range.from}
                onChange={(event) =>
                  setRange({ ...range, from: event.target.value })
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="budget-to">{t("Sampai", "End")}</FieldLabel>
              <Input
                id="budget-to"
                type="date"
                required
                min={range.from}
                value={range.to}
                onChange={(event) =>
                  setRange({ ...range, to: event.target.value })
                }
              />
            </Field>
            <Field orientation="horizontal">
              <Checkbox
                id="budget-repeat"
                checked={repeat}
                onChange={(event) => setRepeat(event.target.checked)}
              />
              <FieldLabel htmlFor="budget-repeat">
                {t("Ulangi setiap bulan", "Repeat every month")}
              </FieldLabel>
            </Field>
            <FieldDescription>
              {repeat
                ? t(
                    "Gunakan tanggal 1 sampai hari terakhir satu bulan. Batas yang sama berlaku setiap bulan berikutnya. Edit atau hapus berlaku untuk seluruh seri, termasuk periode sebelumnya.",
                    "Use the first through last day of one month. The limit repeats each month. Editing or deleting affects the entire series, including past periods."
                  )
                : t(
                    "Budget total dan kategori ditampilkan terpisah, tidak dijumlahkan.",
                    "Total and category budgets are shown separately, not added together."
                  )}
            </FieldDescription>
          </FieldGroup>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="text"
              type="button"
              disabled={pending}
              onClick={onClose}
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending
                ? t("Menyimpan…", "Saving…")
                : t("Simpan budget", "Save budget")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
