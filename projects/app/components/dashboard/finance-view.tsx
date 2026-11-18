"use client"

import Link from "@/components/app-link"
import { useRouter } from "@/hooks/use-app-router"
import { ROUTES } from "@/lib/routes"
import { UnstyledButton } from "@mantine/core"

import { useEffect, useState } from "react"
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  CalendarDaysIcon,
  DownloadIcon,
  FileAudioIcon,
  FileTextIcon,
  ImageIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  WalletCardsIcon,
} from "lucide-react"
import { toast } from "@/components/mantine/notifications"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Input,
  Field,
  FieldLabel,
  Skeleton,
  CompoundAlert,
  CompoundAlertDescription,
  CompoundAlertTitle,
} from "@/components/mantine/primitives"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/mantine/overlays"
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
  financeRangeLabel,
  type FinancePreset,
} from "@/lib/finance"
import { localInput } from "@/lib/agenda"
import { cn } from "@/lib/utils"
import { WorkspaceDisclosure } from "./workspace-disclosure"
import { FinanceReportCharts } from "./finance-report-charts"
import {
  FinanceSelect,
  FinanceTransactionDialog,
  FinanceBudgetDialog,
} from "./finance-forms"
import { DatePicker } from "./date-picker"

type FinanceSection = "overview" | "transactions" | "budgets"

export function FinanceView({
  section = "overview",
}: {
  section?: FinanceSection
}) {
  const { user, isError } = useSession()
  if (isError) return <FinanceError onRetry={() => window.location.reload()} />
  if (!user) return <Skeleton className="h-80 w-full" />
  return (
    <FinanceWorkspace
      key={user.timezone + section}
      timezone={user.timezone}
      section={section}
    />
  )
}

function FinanceWorkspace({
  timezone,
  section,
}: {
  timezone: string
  section: FinanceSection
}) {
  const router = useRouter()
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
  const [printing, setPrinting] = useState(false)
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
  const totalBudget = budgets.find(
    (budget) => !budget.category && budget.cadence === "monthly"
  )
  const showSection = (id: "finance-transactions" | "finance-budgets") =>
    router.push(
      id === "finance-transactions"
        ? ROUTES.financeTransactions
        : ROUTES.financeBudgets
    )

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

  async function exportReport(withTransactions: boolean) {
    setPrinting(true)
    try {
      const { blob, filename } = await financeApi.reportPdf(
        bounds.from,
        bounds.to,
        withTransactions
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success(t("Laporan PDF diunduh.", "PDF report downloaded."))
    } catch (error) {
      toast.error(messageForUser(error))
    } finally {
      setPrinting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] min-w-0 flex-col gap-4 pb-8">
      <header className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <h1 className="text-h1">
              {section === "overview"
                ? t("Keuangan", "Finance")
                : section === "transactions"
                  ? t("Transaksi", "Transactions")
                  : t("Budget", "Budgets")}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              {t(
                section === "overview"
                  ? "Lihat arus kas dan ringkasan keuanganmu."
                  : section === "transactions"
                    ? "Catat, cari, dan kelola pemasukan serta pengeluaran."
                    : "Atur batas pengeluaran dan pantau pemakaian tiap siklus.",
                section === "overview"
                  ? "Review your cash flow and financial overview."
                  : section === "transactions"
                    ? "Record, find, and manage income and expenses."
                    : "Set spending limits and track usage each cycle."
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {section === "overview" && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outlined"
                      disabled={printing || finance.summary.isPending}
                    />
                  }
                >
                  <DownloadIcon data-icon="inline-start" />
                  {printing
                    ? t("Menyiapkan…", "Preparing…")
                    : t("Ekspor PDF", "Export PDF")}
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-64 max-w-[calc(100vw-2rem)]"
                >
                  <DropdownMenuItem
                    className="min-h-12 px-3"
                    onClick={() => void exportReport(false)}
                  >
                    {t("Ringkasan saja", "Summary only")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="min-h-12 px-3"
                    onClick={() => void exportReport(true)}
                  >
                    {t(
                      "Ringkasan + daftar transaksi",
                      "Summary + transaction list"
                    )}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button
              onClick={() =>
                section === "budgets"
                  ? setBudgetEditor("new")
                  : setTransactionEditor("new")
              }
            >
              <PlusIcon data-icon="inline-start" />
              {section === "budgets"
                ? t("Buat budget", "Create budget")
                : t("Catat transaksi", "Add transaction")}
            </Button>
          </div>
        </div>

        {section !== "budgets" && (
          <div
            className={cn(
              "grid min-w-0 grid-cols-1 gap-4 rounded-xl border border-border bg-card p-4",
              preset === "custom"
                ? "lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:items-end"
                : "sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] sm:items-end"
            )}
          >
            <FinanceSelect
              className="min-w-0 [&_button[data-slot=select-trigger]]:h-11"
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
            {preset === "custom" ? (
              <form
                className="grid min-w-0 grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:contents"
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
                <Field className="min-w-0">
                  <FieldLabel htmlFor="finance-from">
                    {t("Dari", "From")}
                  </FieldLabel>
                  <DatePicker
                    id="finance-from"
                    value={draftRange.from}
                    startYear={1970}
                    compact
                    onChange={(from) =>
                      setDraftRange((current) => ({
                        from,
                        to: current.to < from ? from : current.to,
                      }))
                    }
                  />
                </Field>
                <Field className="min-w-0">
                  <FieldLabel htmlFor="finance-to">
                    {t("Sampai", "To")}
                  </FieldLabel>
                  <DatePicker
                    id="finance-to"
                    value={draftRange.to}
                    min={draftRange.from}
                    startYear={1970}
                    compact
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
            ) : (
              <div className="flex min-w-0 items-start gap-3 sm:pb-1">
                <CalendarDaysIcon
                  className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {financeRangeLabel(range.from, range.to, locale)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("Zona waktu", "Time zone")}: {timezone}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      <nav
        aria-label={t("Bagian keuangan", "Finance sections")}
        className="workspace-finance-navigation"
      >
        {(
          [
            ["overview", ROUTES.finance, t("Ringkasan", "Overview")],
            [
              "transactions",
              ROUTES.financeTransactions,
              t("Transaksi", "Transactions"),
            ],
            ["budgets", ROUTES.financeBudgets, t("Budget", "Budgets")],
          ] as const
        ).map(([value, href, label]) => (
          <Link
            key={value}
            href={href}
            aria-current={section === value ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {section === "overview" && (
        <section id="finance-report" className="flex min-w-0 flex-col gap-4">
          {finance.summary.isError && (
            <FinanceError onRetry={() => void finance.summary.refetch()} />
          )}
          {finance.summary.isPending || finance.budgets.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            summary && (
              <div className="workspace-finance-summary grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
                <div className="min-w-0 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
                  <p className="mb-2 text-sm text-muted-foreground">
                    {t("Budget aktif bulan ini", "Active budget this month")}
                  </p>
                  {totalBudget ? (
                    <>
                      <p
                        className={cn(
                          "text-xl font-semibold tabular-nums",
                          (totalBudget.spentIdr ?? 0) > totalBudget.limitIdr &&
                            "text-destructive-text"
                        )}
                      >
                        {money.format(
                          Math.abs(
                            totalBudget.limitIdr - (totalBudget.spentIdr ?? 0)
                          )
                        )}
                        <span className="ml-1 text-xs font-normal">
                          {(totalBudget.spentIdr ?? 0) > totalBudget.limitIdr
                            ? t("melewati batas", "over budget")
                            : t("tersisa", "remaining")}
                        </span>
                      </p>
                      <progress
                        aria-label={t("Pemakaian budget", "Budget usage")}
                        value={Math.min(
                          100,
                          Math.round(
                            ((totalBudget.spentIdr ?? 0) /
                              totalBudget.limitIdr) *
                              100
                          )
                        )}
                        max={100}
                        className="mt-3 h-2 w-full accent-primary"
                      />
                      <p className="mt-2 text-xs text-muted-foreground">
                        {money.format(totalBudget.spentIdr ?? 0)} /{" "}
                        {money.format(totalBudget.limitIdr)}
                      </p>
                    </>
                  ) : (
                    <Button
                      variant="text"
                      className="px-0"
                      onClick={() => showSection("finance-budgets")}
                    >
                      {t("Lihat budget", "View budgets")}
                    </Button>
                  )}
                </div>
              </div>
            )
          )}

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
            <WorkspaceDisclosure
              title={t("Arus kas & kategori", "Cash flow & categories")}
            >
              <FinanceReportCharts summary={summary} />
            </WorkspaceDisclosure>
          )}
        </section>
      )}

      <div className="grid min-w-0 gap-4">
        {section === "overview" && summary && summary.transactionCount > 0 && (
          <WorkspaceDisclosure
            title={t("Sumber pembayaran", "Payment sources")}
          >
            <FinanceReportCharts summary={summary} section="sources" />
          </WorkspaceDisclosure>
        )}
        {section === "budgets" && (
          <Card id="finance-budgets" className="min-w-0 scroll-mt-20 bg-card">
            <CardHeader className="sm:grid-cols-[minmax(0,1fr)_auto]">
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
              {finance.budgets.isPending ? (
                <Skeleton className="h-52 w-full" />
              ) : finance.budgets.isError ? (
                <FinanceError onRetry={() => void finance.budgets.refetch()} />
              ) : !budgets.length ? (
                <p className="text-sm text-muted-foreground">
                  {t(
                    "Belum ada budget aktif. Mulai dari batas pengeluaran bulananmu.",
                    "No active budget yet. Start with a monthly spending limit."
                  )}
                </p>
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
                                {budgetDate.format(
                                  new Date(`${budget.periodStart}T12:00:00Z`)
                                )}
                                {budget.periodStart !== budget.periodEnd && (
                                  <>
                                    {" "}
                                    –{" "}
                                    {budgetDate.format(
                                      new Date(`${budget.periodEnd}T12:00:00Z`)
                                    )}
                                  </>
                                )}{" "}
                                · {budget.periodTimezone}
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
                            {money.format(spent)} /{" "}
                            {money.format(budget.limitIdr)} · {percent}%
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {section === "transactions" && (
        <Card
          id="finance-transactions"
          className="min-w-0 scroll-mt-20 bg-card"
        >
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
                  changeFilter({
                    category: value === "all" ? undefined : value,
                  })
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
              <FinanceError
                onRetry={() => void finance.transactions.refetch()}
              />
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
                <div className="min-w-0 divide-y divide-border">
                  <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,.85fr)_minmax(0,1fr)_88px] gap-3 rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground xl:grid">
                    <span>{t("Tanggal", "Date")}</span>
                    <span>{t("Keterangan", "Description")}</span>
                    <span>{t("Kategori", "Category")}</span>
                    <span>{t("Sumber", "Source")}</span>
                    <span>{t("Jenis", "Type")}</span>
                    <span>{t("Jumlah", "Amount")}</span>
                    <span className="sr-only">{t("Aksi", "Actions")}</span>
                  </div>
                  {page.items.map((transaction) => (
                    <div
                      key={transaction.id}
                      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 px-1 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:items-center xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,.85fr)_minmax(0,1fr)_88px] xl:px-3"
                    >
                      <div
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-full xl:hidden",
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
                      <p className="hidden text-xs text-muted-foreground tabular-nums xl:block">
                        {localInput(
                          new Date(transaction.occurredAt),
                          timezone
                        ).replace("T", " ")}
                      </p>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {transaction.merchant ||
                            transaction.description ||
                            transaction.category}
                        </p>
                        <p className="text-xs break-words text-muted-foreground xl:hidden">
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
                      <span className="hidden truncate text-xs capitalize xl:block">
                        {transaction.category}
                      </span>
                      <span className="hidden truncate text-xs xl:block">
                        {transaction.paymentSource ||
                          t("Tanpa sumber", "No source")}
                      </span>
                      <span
                        className={cn(
                          "hidden w-fit rounded-full px-2 py-1 text-xs xl:block",
                          transaction.type === "income"
                            ? "bg-success-tint text-success-text"
                            : "bg-destructive-tint text-destructive-text"
                        )}
                      >
                        {transaction.type === "income"
                          ? t("Pemasukan", "Income")
                          : t("Pengeluaran", "Expense")}
                      </span>
                      <p
                        className={cn(
                          "col-start-2 font-semibold tabular-nums sm:col-auto",
                          transaction.type === "expense" &&
                            "text-destructive-text"
                        )}
                      >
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
                          aria-label={t(
                            "Hapus transaksi",
                            "Delete transaction"
                          )}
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
                  <p
                    aria-live="polite"
                    className="text-sm text-muted-foreground"
                  >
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
      )}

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
      <UnstyledButton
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
      </UnstyledButton>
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
    <div className="flex min-w-0 items-start gap-3 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
      <span className="workspace-finance-metric-icon flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-text [&_svg]:size-5">
        {icon ?? <WalletCardsIcon />}
      </span>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{title}</p>
        <p className="workspace-finance-amount mt-1 min-w-0 text-xl font-semibold tabular-nums">
          {money.format(amount)}
        </p>
        {caption && (
          <p className="mt-1 text-xs text-muted-foreground">{caption}</p>
        )}
      </div>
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
