"use client"

import dynamic from "next/dynamic"
import type { ApexOptions } from "apexcharts"
import type { FinanceSummary } from "@/lib/api/types"

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false })
const money = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 })

export function FinanceReportCharts({ summary }: { summary: FinanceSummary }) {
  const categories = summary.timeline.map((item) => item.bucket)
  const chartOptions: ApexOptions = {
    chart: { toolbar: { show: false }, zoom: { enabled: false }, fontFamily: "inherit" },
    colors: ["#2e9e6b", "#e26a6a"],
    dataLabels: { enabled: false },
    stroke: { curve: "smooth", width: 3 },
    fill: { type: "gradient", gradient: { opacityFrom: 0.24, opacityTo: 0.02 } },
    grid: { borderColor: "var(--border)", strokeDashArray: 4 },
    xaxis: { type: "category", categories, labels: { formatter: (value) => formatBucket(value) } },
    yaxis: { labels: { formatter: (value) => `Rp ${money.format(value)}` } },
    tooltip: { y: { formatter: (value) => `Rp ${new Intl.NumberFormat("id-ID").format(value)}` } },
    legend: { position: "top", horizontalAlign: "left" },
  }
  const donutOptions: ApexOptions = {
    chart: { fontFamily: "inherit" },
    colors: ["#2e9e6b", "#f0a81e", "#e26a6a", "#5d7082", "#b47a5a"],
    labels: summary.categories.map((item) => item.category),
    dataLabels: { enabled: false },
    legend: { position: "bottom" },
    stroke: { width: 3, colors: ["var(--card)"] },
    tooltip: { y: { formatter: (value) => `Rp ${new Intl.NumberFormat("id-ID").format(value)}` } },
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.7fr)]">
      <div className="min-w-0">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div><h2 className="text-h2">Arus kas</h2><p className="text-sm text-muted-foreground">Pemasukan dan pengeluaran per periode.</p></div>
          <span className="rounded-full bg-success-tint px-3 py-1 text-xs font-medium text-success-text">Live report</span>
        </div>
        {summary.timeline.length ? <Chart type="area" height={310} options={chartOptions} series={[{ name: "Pemasukan", data: summary.timeline.map((item) => item.income) }, { name: "Pengeluaran", data: summary.timeline.map((item) => item.expense) }]} /> : <ChartEmpty />}
      </div>
      <div className="min-w-0 border-t border-border pt-6 xl:border-t-0 xl:border-l xl:pl-6 xl:pt-0">
        <h2 className="text-h2">Kategori pengeluaran</h2><p className="text-sm text-muted-foreground">Lima kategori terbesar pada periode aktif.</p>
        {summary.categories.length ? <Chart type="donut" height={310} options={donutOptions} series={summary.categories.map((item) => item.amount)} /> : <ChartEmpty />}
      </div>
    </div>
  )
}

function formatBucket(value: string | number) {
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return String(value || "")
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(date)
}

function ChartEmpty() {
  return <div className="flex h-[250px] items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">Belum ada data pada periode ini.</div>
}
