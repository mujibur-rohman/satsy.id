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

export function FinanceReportCharts({ summary }: { summary: FinanceSummary }) {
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
    colors: ["#2e9e6b", "#e26a6a"],
    dataLabels: { enabled: false },
    stroke: { curve: "smooth", width: 3 },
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
        formatter: (value) =>
          `Rp ${new Intl.NumberFormat("id-ID").format(value)}`,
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
    colors: ["#2e9e6b", "#f0a81e", "#e26a6a", "#5d7082", "#b47a5a"],
    labels: categoryRows.map((item) => item.category),
    dataLabels: { enabled: false },
    legend: { position: "bottom" },
    stroke: { width: 3, colors: ["var(--card)"] },
    tooltip: {
      y: {
        formatter: (value) =>
          `Rp ${new Intl.NumberFormat("id-ID").format(value)}`,
      },
    },
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.7fr)]">
      <div className="min-w-0 overflow-hidden">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-h2">
              {t("Arus kas tercatat", "Recorded cash flow")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t(
                "Pemasukan dan pengeluaran terkonfirmasi per periode.",
                "Confirmed income and expenses by period."
              )}
            </p>
          </div>
        </div>
        {summary.timeline.length ? (
          <Chart
            type="area"
            height={310}
            options={chartOptions}
            series={[
              {
                name: "Pemasukan",
                data: summary.timeline.map((item) => item.income),
              },
              {
                name: "Pengeluaran",
                data: summary.timeline.map((item) => item.expense),
              },
            ]}
          />
        ) : (
          <ChartEmpty />
        )}
      </div>
      <div className="min-w-0 overflow-hidden border-t border-border pt-6 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6">
        <h2 className="text-h2">
          {t("Kategori pengeluaran", "Spending categories")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t(
            "Seluruh pengeluaran terkonfirmasi pada periode aktif.",
            "All confirmed spending in this period."
          )}
        </p>
        {categoryRows.length ? (
          <Chart
            type="donut"
            height={310}
            options={donutOptions}
            series={categoryRows.map((item) => item.amount)}
          />
        ) : (
          <ChartEmpty />
        )}
      </div>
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
