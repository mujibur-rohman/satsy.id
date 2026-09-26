"use client"

import { useEffect, useState } from "react"
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  DownloadIcon,
  FileAudioIcon,
  FileTextIcon,
  ImageIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  WalletCardsIcon,
} from "lucide-react"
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
import { Input } from "@/components/ui/finance-input"
import { Field, FieldLabel } from "@/components/ui/field"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  CompoundAlert,
  CompoundAlertDescription,
  CompoundAlertTitle,
} from "@/components/ui/compound-alert"
import { useI18n } from "@/components/locale-provider"
import { useFinance } from "@/hooks/use-finance"
import { useDownloadAttachment } from "@/hooks/use-attachments"
import { useSession } from "@/hooks/use-session"
import { financeApi, type FinanceFilters } from "@/lib/api/finance"
import { attachmentsApi } from "@/lib/api/attachments"
import { messageForUser } from "@/lib/api/error"
import type {
  FinancialAttachment,
  FinancialBudget,
  FinancialTransaction,
} from "@/lib/api/types"
import {
  financeBounds,
  financeCsv,
  financeMoney as money,
  financeRange,
  type FinancePreset,
} from "@/lib/finance"
import { localInput } from "@/lib/agenda"
import { cn } from "@/lib/utils"
import { FinanceReportCharts } from "./finance-report-charts"
import {
  FinanceSelect,
  FinanceTransactionDialog,
  FinanceBudgetDialog,
} from "./finance-forms"
import { DatePicker } from "./date-picker"

export function FinanceView() {
  const { user, isError } = useSession()
  if (isError) return <FinanceError onRetry={() => window.location.reload()} />
  if (!user) return <Skeleton className="h-80 w-full" />
  return <FinanceWorkspace key={user.timezone} timezone={user.timezone} />
}

function FinanceWorkspace({ timezone }: { timezone: string }) {
  const { t, locale } = useI18n()
  const budgetDate = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
  const [range, setRange] = useState(() => financeRange("month", timezone))
  const [draftRange, setDraftRange] = useState(range)
  const [preset, setPreset] = useState<FinancePreset>("month")
  useEffect(() => {
    if (preset === "custom") return
    const refreshPeriod = () => {
      const next = financeRange(preset, timezone)
      setRange((current) =>
        current.from === next.from && current.to === next.to ? current : next
      )
      setDraftRange((current) =>
        current.from === next.from && current.to === next.to ? current : next
      )
    }
    const interval = window.setInterval(refreshPeriod, 30_000)
    return () => window.clearInterval(interval)
  }, [preset, timezone])
  const [filters, setFilters] = useState<FinanceFilters>({})
  const [search, setSearch] = useState("")
  const [transactionEditor, setTransactionEditor] = useState<
    FinancialTransaction | "new" | null
  >(null)
  const [budgetEditor, setBudgetEditor] = useState<
    FinancialBudget | "new" | null
  >(null)
  const [deleting, setDeleting] = useState<{
    id: string
    kind: "transaction" | "budget"
    title: string
    recurring?: boolean
  } | null>(null)
  const [exporting, setExporting] = useState(false)
  const bounds = financeBounds(range.from, range.to, timezone)
  const finance = useFinance(bounds.from, bounds.to, filters)
  const summary = finance.summary.data
  const page = finance.transactions.data
  const budgets = finance.budgets.data ?? []
  const categories = finance.categories.data ?? []
  const busy =
    finance.createTransaction.isPending || finance.updateTransaction.isPending
  const changeFilter = (patch: FinanceFilters) =>
    setFilters((value) => ({ ...value, ...patch, offset: 0 }))
  const totals = budgets.filter((budget) => !budget.category)
  const totalBudget = totals.length === 1 ? totals[0] : undefined
  const overspent = budgets.filter(
    (budget) => (budget.spentIdr ?? 0) > budget.limitIdr
  )
  const showSection = (id: "finance-transactions" | "finance-budgets") =>
    document.getElementById(id)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start",
    })

  function selectPeriod(value: string) {
    setPreset(value as FinancePreset)
    if (value === "custom") return
    const next = financeRange(
      value as Exclude<FinancePreset, "custom">,
      timezone
    )
    setRange(next)
    setDraftRange(next)
    changeFilter({})
  }

  async function exportTransactions() {
    setExporting(true)
    try {
      const rows = await financeApi.exportTransactions(
        bounds.from,
        bounds.to,
        filters
      )
      if (!rows.length)
        return void toast.info(
          t("Tidak ada transaksi sesuai filter.", "No matching transactions.")
        )
      const url = URL.createObjectURL(
        new Blob([financeCsv(rows, timezone)], {
          type: "text/csv;charset=utf-8",
        })
      )
      const link = document.createElement("a")
      link.href = url
      link.download = `satsy-keuangan-${range.from}-${range.to}.csv`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success(
        t(
          `${rows.length} transaksi diekspor.`,
          `${rows.length} transactions exported.`
        )
      )
    } catch (error) {
      toast.error(messageForUser(error))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[1400px] min-w-0 flex-col gap-5 pb-8 sm:gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">{t("Keuangan", "Finance")}</h1>
          <p className="text-muted-foreground">
            {t(
              "Catat keseharian. Kenali pengeluaran. Jaga budget.",
              "Track your day. Understand spending. Stay on budget."
            )}
          </p>
        </div>
        <Button
          className="w-full sm:w-auto"
          onClick={() => setTransactionEditor("new")}
        >
          <PlusIcon data-icon="inline-start" />
          {t("Catat transaksi", "Add transaction")}
        </Button>
      </header>

      <Card id="finance-report" className="min-w-0 bg-card">
        <CardHeader>
          <CardTitle>
            <h2 className="text-h2">{t("Ringkasan", "Overview")}</h2>
          </CardTitle>
          <CardDescription>
            {t(
              "Laporan dari transaksi yang tercatat.",
              "A report of your transactions."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:flex-wrap sm:items-end">
            <FinanceSelect
              className="w-full sm:w-48"
              label={t("Periode laporan", "Report period")}
              value={preset}
              onChange={selectPeriod}
              options={[
                ["day", t("Hari ini", "Today")],
                ["week", t("Minggu ini", "This week")],
                ["month", t("Bulan ini", "This month")],
                ["quarter", t("3 bulan", "3 months")],
                ["custom", t("Pilih tanggal", "Custom dates")],
              ]}
            />
            {preset === "custom" && (
              <form
                className="grid w-full grid-cols-1 items-end gap-3 sm:flex sm:w-auto sm:flex-wrap"
                onSubmit={(event) => {
                  event.preventDefault()
                  try {
                    financeBounds(draftRange.from, draftRange.to, timezone)
                    setRange(draftRange)
                    changeFilter({})
                  } catch (error) {
                    toast.error((error as Error).message)
                  }
                }}
              >
                <Field className="min-w-0 sm:w-52">
                  <FieldLabel htmlFor="finance-from">
                    {t("Dari", "From")}
                  </FieldLabel>
                  <DatePicker
                    id="finance-from"
                    value={draftRange.from}
                    startYear={1970}
                    onChange={(from) =>
                      setDraftRange((current) => ({
                        from,
                        to: current.to < from ? from : current.to,
                      }))
                    }
                  />
                </Field>
                <Field className="min-w-0 sm:w-52">
                  <FieldLabel htmlFor="finance-to">
                    {t("Sampai", "To")}
                  </FieldLabel>
                  <DatePicker
                    id="finance-to"
                    value={draftRange.to}
                    min={draftRange.from}
                    startYear={1970}
                    onChange={(to) =>
                      setDraftRange((current) => ({ ...current, to }))
                    }
                  />
                </Field>
                <Button
                  variant="outlined"
                  type="submit"
                  className="w-full sm:w-auto"
                >
                  {t("Terapkan", "Apply")}
                </Button>
              </form>
            )}
            <p className="text-xs break-words text-muted-foreground sm:pb-2">
              {range.from} - {range.to} · {timezone}
            </p>
          </div>

          {finance.summary.isError && (
            <FinanceError onRetry={() => void finance.summary.refetch()} />
          )}
          {finance.summary.isPending || finance.budgets.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            summary && (
              <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
                <FinanceMetric
                  title={t("Pengeluaran tercatat", "Recorded spending")}
                  amount={summary.expense}
                  icon={<ArrowUpRightIcon />}
                />
                <FinanceMetric
                  title={t("Pemasukan tercatat", "Recorded income")}
                  amount={summary.income}
                  icon={<ArrowDownLeftIcon />}
                />
                <FinanceMetric
                  title={t("Selisih masuk–keluar", "Income minus expenses")}
                  amount={summary.income - summary.expense}
                  caption={t("Bukan saldo rekening", "Not your bank balance")}
                />
              </div>
            )
          )}

          <div className="flex min-w-0 flex-col gap-6 border-t border-border pt-6">
            {summary && summary.transactionCount === 0 && (
              <FinanceEmpty
                title={t(
                  "Mulai dari satu transaksi",
                  "Start with one transaction"
                )}
                description={t(
                  "Catat di sini atau lewat chat: “makan siang 35rb pakai GoPay”.",
                  "Add one here or in chat: “lunch 35k using GoPay”."
                )}
              />
            )}
            {summary && summary.transactionCount > 0 && (
              <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
                <div className="min-w-0">
                  <div className="mb-4">
                    <h2 className="font-heading text-base font-medium">
                      {t("Yang perlu diperhatikan", "Needs your attention")}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {t(
                        "Semua transaksi langsung masuk laporan.",
                        "All transactions immediately count toward reports."
                      )}
                    </p>
                  </div>
                  <div className="flex flex-col gap-4">
                    {overspent.length > 0 && (
                      <Button
                        variant="text"
                        className="w-fit"
                        onClick={() => showSection("finance-budgets")}
                      >
                        {t(
                          `${overspent.length} budget melewati batas`,
                          `${overspent.length} budgets exceeded`
                        )}
                      </Button>
                    )}
                    {!budgets.length && (
                      <Button
                        variant="outlined"
                        className="w-fit"
                        onClick={() => setBudgetEditor("new")}
                      >
                        {t("Buat budget pertama", "Create your first budget")}
                      </Button>
                    )}
                  </div>
                </div>
                <div className="min-w-0 border-t border-border pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                  <div className="mb-4">
                    <h2 className="font-heading text-base font-medium">
                      {t("Pengeluaran terbesar", "Largest spending category")}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {t(
                        "Berdasarkan catatan pada periode aktif.",
                        "Based on records in this period."
                      )}
                    </p>
                  </div>
                  <div className="flex flex-col gap-3">
                    {summary.categories[0] ? (
                      <>
                        <p className="text-xl font-semibold capitalize">
                          {summary.categories[0].category}
                        </p>
                        <p className="text-2xl tabular-nums">
                          {money.format(summary.categories[0].amount)}
                        </p>
                        <Button
                          variant="text"
                          className="w-fit"
                          onClick={() => {
                            setFilters({
                              category: summary.categories[0].category,
                              type: "expense",
                            })
                            setSearch("")
                            showSection("finance-transactions")
                          }}
                        >
                          {t("Lihat transaksinya", "View transactions")}
                        </Button>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {t("Belum ada pengeluaran.", "No expenses yet.")}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
            {summary && summary.transactionCount > 0 && (
              <FinanceReportCharts summary={summary} />
            )}
          </div>
        </CardContent>
      </Card>

      <Card id="finance-transactions" className="min-w-0 scroll-mt-20 bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <h2 className="text-h2">{t("Transaksi", "Transactions")}</h2>
          </CardTitle>
          <CardDescription>
            {t(
              "Cari dan kelola catatan keuanganmu.",
              "Find and manage your records."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-5">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <form
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:col-span-2"
              onSubmit={(event) => {
                event.preventDefault()
                changeFilter({ search: search.trim() || undefined })
              }}
            >
              <Field>
                <FieldLabel htmlFor="finance-search">
                  {t("Cari transaksi", "Search transactions")}
                </FieldLabel>
                <Input
                  id="finance-search"
                  placeholder={t(
                    "Keterangan, kategori, sumber",
                    "Description, category, source"
                  )}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  maxLength={200}
                />
              </Field>
              <Button type="submit" variant="outlined">
                {t("Cari", "Search")}
              </Button>
            </form>
            <FinanceSelect
              label={t("Jenis", "Type")}
              value={filters.type ?? "all"}
              onChange={(value) =>
                changeFilter({
                  type:
                    value === "all"
                      ? undefined
                      : (value as FinanceFilters["type"]),
                })
              }
              options={[
                ["all", t("Semua jenis", "All types")],
                ["income", t("Pemasukan", "Income")],
                ["expense", t("Pengeluaran", "Expense")],
              ]}
            />
            <FinanceSelect
              label={t("Kategori", "Category")}
              value={filters.category ?? "all"}
              onChange={(value) =>
                changeFilter({ category: value === "all" ? undefined : value })
              }
              options={[
                ["all", t("Semua kategori", "All categories")],
                ...categories.map((category): [string, string] => [
                  category,
                  category.toUpperCase(),
                ]),
              ]}
            />
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-3">
              <Button
                variant="text"
                onClick={() => {
                  setFilters({})
                  setSearch("")
                }}
              >
                {t("Reset filter", "Reset filters")}
              </Button>
              <Button
                variant="outlined"
                disabled={
                  exporting || !page?.total || finance.transactions.isFetching
                }
                onClick={() => void exportTransactions()}
              >
                <DownloadIcon data-icon="inline-start" />
                {exporting
                  ? t("Mengekspor…", "Exporting…")
                  : t("Ekspor hasil filter", "Export filtered results")}
              </Button>
            </div>
          </div>
          {finance.transactions.isError ? (
            <FinanceError onRetry={() => void finance.transactions.refetch()} />
          ) : finance.transactions.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : !page?.items.length ? (
            <FinanceEmpty
              title={t("Tidak ada transaksi", "No transactions")}
              description={t(
                "Coba ubah filter atau catat transaksi baru.",
                "Try different filters or add a transaction."
              )}
            />
          ) : (
            <>
              <div className="flex flex-col divide-y divide-border">
                {page.items.map((transaction) => (
                  <div
                    key={transaction.id}
                    className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:items-center"
                  >
                    <div
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-full",
                        transaction.type === "income"
                          ? "bg-success-tint text-success-text"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {transaction.type === "income" ? (
                        <ArrowDownLeftIcon className="size-5" />
                      ) : (
                        <ArrowUpRightIcon className="size-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {transaction.merchant ||
                          transaction.description ||
                          transaction.category}
                      </p>
                      <p className="text-xs break-words text-muted-foreground">
                        {localInput(
                          new Date(transaction.occurredAt),
                          timezone
                        ).replace("T", " ")}{" "}
                        · {transaction.category} ·{" "}
                        {transaction.paymentSource ||
                          t("Tanpa sumber", "No source")}
                      </p>
                      {transaction.attachment && (
                        <FinanceAttachment
                          attachment={transaction.attachment}
                        />
                      )}
                    </div>
                    <p className="col-start-2 font-semibold tabular-nums sm:col-auto">
                      {transaction.type === "income" ? "+" : "−"}
                      {money.format(transaction.amountIdr)}
                    </p>
                    <div className="col-start-2 flex flex-wrap justify-start gap-1 sm:col-auto sm:justify-end">
                      <Button
                        size="sm"
                        variant="text"
                        iconOnly
                        aria-label={t("Edit transaksi", "Edit transaction")}
                        onClick={() => setTransactionEditor(transaction)}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        size="sm"
                        variant="text"
                        iconOnly
                        aria-label={t("Hapus transaksi", "Delete transaction")}
                        onClick={() =>
                          setDeleting({
                            id: transaction.id,
                            kind: "transaction",
                            title:
                              transaction.merchant ||
                              transaction.description ||
                              transaction.category,
                          })
                        }
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p aria-live="polite" className="text-sm text-muted-foreground">
                  {page.offset + 1}–{page.offset + page.items.length} /{" "}
                  {page.total} {t("transaksi", "transactions")}
                </p>
                <div className="flex gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                  <Button
                    variant="outlined"
                    disabled={!page.offset}
                    onClick={() =>
                      setFilters({
                        ...filters,
                        offset: Math.max(0, page.offset - page.limit),
                      })
                    }
                  >
                    {t("Sebelumnya", "Previous")}
                  </Button>
                  <Button
                    variant="outlined"
                    disabled={page.nextOffset === null}
                    onClick={() =>
                      setFilters({ ...filters, offset: page.nextOffset ?? 0 })
                    }
                  >
                    {t("Berikutnya", "Next")}
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card id="finance-budgets" className="min-w-0 scroll-mt-20 bg-card">
        <CardHeader>
          <CardTitle>
            <h2 className="text-h2">{t("Budget", "Budgets")}</h2>
          </CardTitle>
          <CardDescription>
            {t(
              "Budget aktif hari, minggu, dan bulan ini. Pemakaian otomatis reset saat siklus baru, terpisah dari filter laporan.",
              "Active budgets for today, this week, and this month. Usage resets each cycle, independently of the report filter."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
            <Button
              variant="outlined"
              className="w-full sm:w-auto"
              onClick={() => setBudgetEditor("new")}
            >
              <PlusIcon data-icon="inline-start" />
              {t("Buat budget", "Create budget")}
            </Button>
          </div>
          {finance.budgets.isPending ? (
            <Skeleton className="h-52 w-full" />
          ) : finance.budgets.isError ? (
            <FinanceError onRetry={() => void finance.budgets.refetch()} />
          ) : !budgets.length ? (
            <FinanceEmpty
              title={t(
                "Beri pengeluaran sebuah batas",
                "Give spending a limit"
              )}
              description={t(
                "Mulai dari budget total bulanan atau kategori yang sering kamu pakai.",
                "Start with a monthly total or a frequently used category."
              )}
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {budgets.map((budget) => {
                const spent = budget.spentIdr ?? 0
                const remaining = budget.limitIdr - spent
                const percent = Math.round((spent / budget.limitIdr) * 100)
                return (
                  <div
                    key={budget.id + budget.periodStart}
                    className="min-w-0 rounded-lg border border-border p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-col gap-2">
                          <h3 className="font-heading text-base font-medium">
                            {budget.category ||
                              t("Total pengeluaran", "Total spending")}
                          </h3>
                          <p className="text-sm break-words text-muted-foreground">
                            {budgetDate.format(new Date(`${budget.periodStart}T12:00:00Z`))}
                            {budget.periodStart !== budget.periodEnd && (
                              <> – {budgetDate.format(new Date(`${budget.periodEnd}T12:00:00Z`))}</>
                            )} ·{" "}
                            {budget.periodTimezone}
                          </p>
                          {budget.cadence && (
                            <Badge variant="light" className="w-fit">
                              {budget.cadence === "daily"
                                ? t(
                                    "Harian · reset setiap hari",
                                    "Daily · resets every day"
                                  )
                                : budget.cadence === "weekly"
                                ? t(
                                    "Mingguan · reset setiap Senin",
                                    "Weekly · resets Mondays"
                                  )
                                : t(
                                    "Bulanan · reset setiap tanggal 1",
                                    "Monthly · resets on the 1st"
                                  )}
                            </Badge>
                          )}
                        </div>
                        <div className="flex">
                          <Button
                            variant="text"
                            size="sm"
                            iconOnly
                            aria-label={t("Edit budget", "Edit budget")}
                            onClick={() => setBudgetEditor(budget)}
                          >
                            <PencilIcon />
                          </Button>
                          <Button
                            variant="text"
                            size="sm"
                            iconOnly
                            aria-label={t("Hapus budget", "Delete budget")}
                            onClick={() =>
                              setDeleting({
                                id: budget.id,
                                kind: "budget",
                                title:
                                  budget.category ||
                                  t("Total pengeluaran", "Total spending"),
                                recurring: !!budget.cadence,
                              })
                            }
                          >
                            <Trash2Icon />
                          </Button>
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-col gap-3">
                      <p
                        className={cn(
                          "text-2xl font-semibold tabular-nums",
                          remaining < 0 && "text-destructive"
                        )}
                      >
                        {money.format(Math.abs(remaining))}{" "}
                        <span className="text-sm font-normal">
                          {remaining < 0
                            ? t("melewati batas", "over budget")
                            : t("tersisa", "remaining")}
                        </span>
                      </p>
                      <progress
                        aria-label={t("Pemakaian budget", "Budget usage")}
                        value={Math.min(100, percent)}
                        max={100}
                        className="h-2 w-full accent-primary"
                      />
                      <p className="text-sm text-muted-foreground">
                        {money.format(spent)} / {money.format(budget.limitIdr)}{" "}
                        · {percent}%
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {transactionEditor && (
        <FinanceTransactionDialog
          transaction={transactionEditor === "new" ? null : transactionEditor}
          categories={categories}
          timezone={timezone}
          pending={busy}
          onClose={() => setTransactionEditor(null)}
          onSave={async (input) => {
            if (transactionEditor === "new")
              await finance.createTransaction.mutateAsync(input)
            else
              await finance.updateTransaction.mutateAsync({
                id: transactionEditor.id,
                input,
              })
            setTransactionEditor(null)
            changeFilter({})
            toast.success(t("Transaksi tersimpan.", "Transaction saved."))
          }}
        />
      )}
      {budgetEditor && (
        <FinanceBudgetDialog
          budget={budgetEditor === "new" ? null : budgetEditor}
          categories={categories}
          timezone={timezone}
          pending={
            finance.createBudget.isPending || finance.updateBudget.isPending
          }
          onClose={() => setBudgetEditor(null)}
          onSave={async (input) => {
            if (budgetEditor === "new")
              await finance.createBudget.mutateAsync(input)
            else
              await finance.updateBudget.mutateAsync({
                id: budgetEditor.id,
                input,
              })
            setBudgetEditor(null)
            toast.success(t("Budget tersimpan.", "Budget saved."))
          }}
        />
      )}
      <Dialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (
            !open &&
            !finance.deleteTransaction.isPending &&
            !finance.deleteBudget.isPending
          )
            setDeleting(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("Hapus", "Delete")} {deleting?.title}?
            </DialogTitle>
            <DialogDescription>
              {deleting?.recurring
                ? t(
                    "Seluruh seri budget ini akan dihapus dari tampilan. Transaksi tetap tersimpan.",
                    "This entire budget series will be removed. Transactions are kept."
                  )
                : t(
                    "Catatan ini akan dihapus dari tampilan dan perhitungan.",
                    "This record will be removed from the view and calculations."
                  )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="text"
              onClick={() => setDeleting(null)}
              disabled={
                finance.deleteTransaction.isPending ||
                finance.deleteBudget.isPending
              }
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button
              color="error"
              disabled={
                finance.deleteTransaction.isPending ||
                finance.deleteBudget.isPending
              }
              onClick={async () => {
                if (!deleting) return
                try {
                  if (deleting.kind === "transaction")
                    await finance.deleteTransaction.mutateAsync(deleting.id)
                  else await finance.deleteBudget.mutateAsync(deleting.id)
                  setDeleting(null)
                  changeFilter({})
                } catch {
                  /* Mutation displays the error; keep the dialog open. */
                }
              }}
            >
              {t("Hapus", "Delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function FinanceAttachment({
  attachment,
}: {
  attachment: FinancialAttachment
}) {
  const { t } = useI18n()
  const download = useDownloadAttachment()
  const [source, setSource] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (attachment.kind === "pdf") return
    let cancelled = false

    void attachmentsApi
      .downloadUrl(attachment.id)
      .then(({ url }) => {
        if (!cancelled) setSource(url)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [attachment.id, attachment.kind])

  if (attachment.kind === "image") {
    return (
      <button
        type="button"
        className="mt-2 flex w-fit items-center gap-2 rounded-lg border border-border bg-muted/40 p-1.5 text-left text-xs hover:bg-muted"
        onClick={() =>
          source && window.open(source, "_blank", "noopener,noreferrer")
        }
        disabled={!source}
        title={attachment.filename}
      >
        {source ? (
          // Signed private object URL; Next Image cannot optimize it.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={source}
            alt={t(
              `Struk ${attachment.filename}`,
              `Receipt ${attachment.filename}`
            )}
            className="size-14 rounded-md object-cover"
            onError={() => {
              setSource(null)
              setFailed(true)
            }}
          />
        ) : (
          <span className="flex size-14 items-center justify-center rounded-md bg-secondary">
            <ImageIcon className="size-5" />
          </span>
        )}
        <span className="max-w-40 truncate">
          {failed
            ? t("Foto tidak tersedia", "Photo unavailable")
            : attachment.filename}
        </span>
      </button>
    )
  }

  if (attachment.kind === "audio") {
    return (
      <div className="mt-2 flex max-w-md items-center gap-2">
        <FileAudioIcon className="size-4 shrink-0 text-muted-foreground" />
        {source ? (
          <audio
            controls
            preload="metadata"
            src={source}
            className="h-9 max-w-full min-w-0"
            aria-label={t(
              `Putar ${attachment.filename}`,
              `Play ${attachment.filename}`
            )}
          />
        ) : (
          <span className="text-xs text-muted-foreground">
            {failed
              ? t("Voice note tidak tersedia", "Voice note unavailable")
              : t("Memuat voice note…", "Loading voice note…")}
          </span>
        )}
      </div>
    )
  }

  return (
    <Button
      size="sm"
      variant="outlined"
      className="mt-2"
      disabled={download.isPending}
      onClick={() => download.mutate(attachment.id)}
      title={attachment.filename}
    >
      <FileTextIcon data-icon="inline-start" />
      {download.isPending
        ? t("Menyiapkan PDF…", "Preparing PDF…")
        : t("Unduh PDF", "Download PDF")}
    </Button>
  )
}

function FinanceMetric({
  title,
  amount,
  caption,
  icon,
}: {
  title: string
  amount: number
  caption?: string
  icon?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        {icon}
        {title}
      </p>
      <p className="min-w-0 text-2xl font-semibold break-words tabular-nums">
        {money.format(amount)}
      </p>
      {caption && <p className="text-xs text-muted-foreground">{caption}</p>}
    </div>
  )
}

function FinanceEmpty({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <WalletCardsIcon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

function FinanceError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n()
  return (
    <CompoundAlert variant="destructive">
      <div className="flex flex-col gap-2">
        <CompoundAlertTitle>
          {t(
            "Data keuangan belum berhasil dimuat",
            "Could not load finance data"
          )}
        </CompoundAlertTitle>
        <CompoundAlertDescription>
          {t(
            "Coba lagi untuk melihat angka terbaru.",
            "Try again to see the latest figures."
          )}
        </CompoundAlertDescription>
        <Button variant="outlined" className="w-fit" onClick={onRetry}>
          {t("Coba lagi", "Try again")}
        </Button>
      </div>
    </CompoundAlert>
  )
}
