"use client"

import dynamic from "next/dynamic"
import { useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { useI18n } from "@/components/locale-provider"
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import type { ApexOptions } from "apexcharts"
import type { FinanceSummary } from "@/lib/api/types"

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false })
const money = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
})
const amount = new Intl.NumberFormat("id-ID")

export function FinanceReportCharts({
  summary,
  section = "main",
}: {
  summary: FinanceSummary
  section?: "main" | "sources"
}) {
  const { t } = useI18n()
  const { resolvedTheme } = useTheme()
  const reducedMotion = useSyncExternalStore(
    subscribeMotion,
    getReducedMotion,
    () => true
  )
  const categoryRows =
    summary.categories.length > 6
      ? [
          ...summary.categories.slice(0, 5),
          {
            category: t("Kategori lainnya", "Other categories"),
            amount: summary.categories
              .slice(5)
              .reduce((sum, row) => sum + row.amount, 0),
          },
        ]
      : summary.categories
  const categoryColors = [
    "var(--success)",
    "var(--warning)",
    "var(--destructive)",
    "var(--chart-2)",
    "var(--chart-5)",
    "var(--primary)",
  ]
  const allSources = [...(summary.sources ?? [])]
    .filter((row) => row.income > 0 || row.expense > 0)
    .sort((a, b) => b.expense + b.income - (a.expense + a.income))
  const sourceRows =
    allSources.length > 7
      ? [
          ...allSources.slice(0, 6),
          {
            source: t("Sumber lainnya", "Other sources"),
            income: allSources
              .slice(6)
              .reduce((sum, row) => sum + row.income, 0),
            expense: allSources
              .slice(6)
              .reduce((sum, row) => sum + row.expense, 0),
            count: allSources.slice(6).reduce((sum, row) => sum + row.count, 0),
          },
        ]
      : allSources
  const sourceLabels = sourceRows.map(
    (row) => row.source || t("Belum diisi", "Not specified")
  )
  const categories = summary.timeline.map((item) => item.bucket)
  const chartOptions: ApexOptions = {
    chart: {
      toolbar: { show: false },
      zoom: { enabled: false },
      fontFamily: "inherit",
      animations: { enabled: !reducedMotion },
      foreColor: "var(--muted-foreground)",
      background: "transparent",
    },
    theme: { mode: resolvedTheme === "dark" ? "dark" : "light" },
    colors: ["var(--success)", "var(--destructive)", "var(--chart-5)"],
    dataLabels: { enabled: false },
    stroke: { curve: "smooth", width: [3, 3, 2] },
    fill: {
      type: "gradient",
      gradient: { opacityFrom: 0.24, opacityTo: 0.02 },
    },
    grid: { borderColor: "var(--border)", strokeDashArray: 4 },
    xaxis: {
      type: "category",
      categories,
      labels: { formatter: (value) => formatBucket(value) },
    },
    yaxis: { labels: { formatter: (value) => `Rp ${money.format(value)}` } },
    tooltip: {
      y: {
        formatter: (value) => `Rp ${amount.format(value)}`,
      },
    },
    legend: { position: "top", horizontalAlign: "left" },
  }
  const donutOptions: ApexOptions = {
    chart: {
      fontFamily: "inherit",
      animations: { enabled: !reducedMotion },
      foreColor: "var(--muted-foreground)",
      background: "transparent",
    },
    theme: { mode: resolvedTheme === "dark" ? "dark" : "light" },
    colors: categoryColors,
    labels: categoryRows.map((item) => item.category),
    dataLabels: { enabled: false },
    legend: { show: false },
    plotOptions: {
      pie: {
        donut: {
          size: "68%",
          labels: {
            show: true,
            name: { show: true, fontSize: "12px" },
            value: {
              show: true,
              formatter: (value) => `Rp ${money.format(Number(value))}`,
            },
            total: {
              show: true,
              label: t("Total", "Total"),
              formatter: () => `Rp ${money.format(summary.expense)}`,
            },
          },
        },
      },
    },
    stroke: { width: 3, colors: ["var(--card)"] },
    tooltip: {
      y: {
        formatter: (value) => `Rp ${amount.format(value)}`,
      },
    },
  }
  const sourceOptions: ApexOptions = {
    chart: {
      toolbar: { show: false },
      fontFamily: "inherit",
      animations: { enabled: !reducedMotion },
      foreColor: "var(--muted-foreground)",
      background: "transparent",
    },
    theme: { mode: resolvedTheme === "dark" ? "dark" : "light" },
    colors: ["var(--destructive)", "var(--success)"],
    plotOptions: {
      bar: { horizontal: true, borderRadius: 3, barHeight: "60%" },
    },
    dataLabels: { enabled: false },
    grid: { borderColor: "var(--border)", strokeDashArray: 4 },
    xaxis: {
      categories: sourceLabels,
      labels: { formatter: (value) => `Rp ${money.format(Number(value))}` },
    },
    yaxis: { labels: { maxWidth: 170 } },
    tooltip: {
      y: {
        formatter: (value) => `Rp ${amount.format(value)}`,
      },
    },
    legend: { position: "top", horizontalAlign: "left" },
  }

  return section === "main" ? (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="min-w-0 overflow-hidden rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-h2">{t("Arus kas", "Cash flow")}</h2>
            <p className="text-sm text-muted-foreground">
              {t(
                "Pemasukan, pengeluaran, dan selisihnya per periode.",
                "Income, expenses, and their difference by period."
              )}
            </p>
          </div>
        </div>
        {summary.timeline.length ? (
          <Chart
            type="line"
            height={310}
            options={chartOptions}
            series={[
              {
                name: t("Pemasukan", "Income"),
                type: "area",
                data: summary.timeline.map((item) => item.income),
              },
              {
                name: t("Pengeluaran", "Expenses"),
                type: "area",
                data: summary.timeline.map((item) => item.expense),
              },
              {
                name: t("Selisih masuk–keluar", "Income minus expenses"),
                type: "line",
                data: summary.timeline.map(
                  (item) => item.income - item.expense
                ),
              },
            ]}
          />
        ) : (
          <ChartEmpty />
        )}
      </div>
      <div className="min-w-0 overflow-hidden rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
        <h2 className="text-h2">
          {t("Kategori pengeluaran", "Spending categories")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t(
            "Seluruh pengeluaran pada periode aktif.",
            "All spending in this period."
          )}
        </p>
        {categoryRows.length ? (
          <>
            <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <Chart
                type="donut"
                height={260}
                options={donutOptions}
                series={categoryRows.map((item) => item.amount)}
              />
              <div className="min-w-0">
                {categoryRows.map((row, index) => (
                  <div
                    key={row.category}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-border py-2 text-xs last:border-b-0"
                  >
                    <span className="flex min-w-0 items-center gap-2 truncate capitalize">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: categoryColors[index] }}
                      />
                      {row.category}
                    </span>
                    <span className="tabular-nums">
                      {amount.format(row.amount)}
                    </span>
                    <span className="w-11 text-right text-muted-foreground tabular-nums">
                      {Math.round((row.amount / summary.expense) * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {summary.categories[0] && (
              <div className="mt-2 flex items-center justify-between gap-3 rounded-lg bg-muted/50 p-3 text-sm">
                <span>
                  <span className="block text-xs text-muted-foreground">
                    {t("Pengeluaran terbesar", "Largest spending")}
                  </span>
                  <span className="font-medium capitalize">
                    {summary.categories[0].category}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">
                  {amount.format(summary.categories[0].amount)}
                </span>
              </div>
            )}
          </>
        ) : (
          <ChartEmpty />
        )}
      </div>
    </div>
  ) : (
    <div className="min-w-0 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
      <h2 className="text-h2">
        {t("Per sumber pembayaran", "By payment source")}
      </h2>
      <p className="text-sm text-muted-foreground">
        {t(
          "Pemasukan dan pengeluaran menurut sumber pada periode aktif.",
          "Income and spending by source in the selected period."
        )}
      </p>
      {sourceRows.length ? (
        <>
          <Chart
            type="bar"
            height={Math.max(270, sourceRows.length * 55 + 100)}
            options={sourceOptions}
            series={[
              {
                name: t("Pengeluaran", "Expenses"),
                data: sourceRows.map((row) => row.expense),
              },
              {
                name: t("Pemasukan", "Income"),
                data: sourceRows.map((row) => row.income),
              },
            ]}
          />
          <div className="grid gap-x-5 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-3">
            {sourceRows.map((row, index) => (
              <div
                key={sourceLabels[index]}
                className="min-w-0 border-b border-border py-2"
              >
                <p className="truncate font-medium" title={sourceLabels[index]}>
                  {sourceLabels[index]}
                  <span className="ml-1 font-normal text-muted-foreground">
                    ({row.count} {t("transaksi", "transactions")})
                  </span>
                </p>
                <p className="text-muted-foreground tabular-nums">
                  {t("Keluar", "Out")}: Rp{amount.format(row.expense)} ·{" "}
                  {t("Masuk", "In")}: Rp{amount.format(row.income)}
                </p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <ChartEmpty />
      )}
    </div>
  )
}

function formatBucket(value: string | number) {
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return String(value || "")
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date)
}

function ChartEmpty() {
  const { t } = useI18n()
  return (
    <Empty className="h-[250px]">
      <EmptyHeader>
        <EmptyTitle>
          {t("Belum ada data pada periode ini.", "No data in this period.")}
        </EmptyTitle>
      </EmptyHeader>
    </Empty>
  )
}

function getReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}
function subscribeMotion(callback: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)")
  query.addEventListener("change", callback)
  return () => query.removeEventListener("change", callback)
}
