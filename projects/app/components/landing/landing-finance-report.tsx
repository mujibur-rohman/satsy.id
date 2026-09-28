import { FileTextIcon, TrendingDownIcon } from "lucide-react"

import { LandingFinanceChart } from "@/components/landing/landing-finance-chart"
import { translate, type SupportedLocale } from "@/lib/i18n"

/** Illustrative report. All totals, shares, and budget usage use this dataset. */
export function LandingFinanceReport({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const money = (value: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value)
  const weeks = [650000, 950000, 750000, 900000]
  const income = 8500000
  const expense = weeks.reduce((sum, value) => sum + value, 0)
  const budget = 4000000
  const previousExpense = 3750000
  const usage = Math.round((expense / budget) * 100)
  const decrease = Math.round((1 - expense / previousExpense) * 100)
  const categories = [
    { name: t("Makanan", "Food"), amount: 1200000 },
    { name: t("Belanja", "Shopping"), amount: 1000000 },
    { name: t("Transportasi", "Transport"), amount: 650000 },
    { name: t("Langganan", "Subscriptions"), amount: 400000 },
  ]
  const totals = [
    {
      label: t("Pemasukan tercatat", "Recorded income"),
      value: income,
      color: "text-success-text",
    },
    {
      label: t("Pengeluaran tercatat", "Recorded expenses"),
      value: expense,
      color: "text-primary-text",
    },
    {
      label: t("Selisih masuk–keluar", "Income minus expenses"),
      value: income - expense,
      color: "text-foreground",
    },
  ]

  return (
    <figure
      aria-labelledby="keuangan-laporan-judul"
      className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-card"
    >
      <figcaption className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-5 sm:px-8">
        <div className="flex items-center gap-3">
          <FileTextIcon
            className="size-5 shrink-0 text-primary-text"
            aria-hidden="true"
          />
          <h3 id="keuangan-laporan-judul" className="text-h3 text-foreground">
            {t("Laporan keuangan", "Financial report")}
          </h3>
        </div>
        <p className="text-caption text-muted-foreground">
          {t(
            "1–30 September · Data ilustrasi",
            "September 1–30 · Illustrative data"
          )}
        </p>
      </figcaption>
      <dl className="grid gap-5 border-b border-border px-5 py-6 sm:grid-cols-3 sm:gap-6 sm:px-8">
        {totals.map((total) => (
          <div key={total.label} className="min-w-0">
            <dt className="text-caption text-muted-foreground">
              {total.label}
            </dt>
            <dd
              className={`mt-2 font-heading text-[1.75rem] leading-tight font-semibold sm:text-[1.25rem] lg:text-[1.75rem] ${total.color}`}
              data-numeric
            >
              {money(total.value)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-1 gap-8 px-5 py-8 sm:px-8 md:grid-cols-2 md:gap-12">
        <LandingFinanceChart locale={locale} weeks={weeks} />
        <div className="min-w-0">
          <h4 className="text-h3 text-foreground">
            {t("Kategori pengeluaran", "Spending categories")}
          </h4>
          <p className="mt-1 text-caption text-muted-foreground">
            {t(
              "Lihat porsi belanja tiap kategori",
              "See each category’s share of spending"
            )}
          </p>
          <ul className="mt-6 flex flex-col gap-5">
            {categories.map((category) => {
              const share = Math.round((category.amount / expense) * 100)
              return (
                <li key={category.name}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-caption">
                    <span className="text-foreground">{category.name}</span>
                    <span className="text-muted-foreground" data-numeric>
                      {money(category.amount)} · {share}%
                    </span>
                  </div>
                  <div
                    className="mt-2 h-2 overflow-hidden rounded-full bg-secondary/50"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(category.amount / expense) * 100}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-8 border-t border-border bg-secondary/15 px-5 py-6 sm:px-8 md:grid-cols-2 md:gap-12">
        <div className="min-w-0">
          <div className="flex flex-wrap justify-between gap-2 text-label text-foreground">
            <p>{t("Anggaran bulanan", "Monthly budget")}</p>
            <p data-numeric>
              {usage}% {t("terpakai", "used")}
            </p>
          </div>
          <div
            role="meter"
            aria-label={t("Anggaran bulanan terpakai", "Monthly budget spent")}
            aria-valuenow={expense}
            aria-valuemin={0}
            aria-valuemax={budget}
            aria-valuetext={`${money(expense)} / ${money(budget)}`}
            className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(expense / budget) * 100}%` }}
            />
          </div>
          <p className="mt-3 text-caption text-muted-foreground">
            {t("Sisa", "Remaining")}{" "}
            <span className="text-foreground" data-numeric>
              {money(budget - expense)}
            </span>{" "}
            {t("dari anggaran", "of a")}{" "}
            <span data-numeric>{money(budget)}</span>
            {t(".", " budget.")}
          </p>
        </div>
        <div className="flex items-start gap-3">
          <TrendingDownIcon
            className="mt-1 size-5 shrink-0 text-success-text"
            aria-hidden="true"
          />
          <div>
            <p className="text-label text-foreground">
              {t(
                `Pengeluaran turun ${decrease}%`,
                `Spending decreased by ${decrease}%`
              )}
            </p>
            <p className="mt-2 text-caption text-muted-foreground">
              {t(
                "Dibandingkan periode sebelumnya:",
                "Compared with the previous period:"
              )}{" "}
              <span data-numeric>{money(previousExpense)}</span> →{" "}
              <span data-numeric>{money(expense)}</span>.
            </p>
          </div>
        </div>
      </div>
    </figure>
  )
}
