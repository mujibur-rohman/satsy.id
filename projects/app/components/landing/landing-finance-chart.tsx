import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingFinanceChart({
  locale,
  weeks,
}: {
  locale: SupportedLocale
  weeks: readonly number[]
}) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const amount = new Intl.NumberFormat(locale)
  const scale = Math.max(...weeks, 1)

  return (
    <div className="min-w-0">
      <h4 className="text-h3 text-foreground">
        {t("Pengeluaran per minggu", "Weekly spending")}
      </h4>
      <p className="mt-1 text-caption text-muted-foreground">
        {t("Dalam rupiah · September", "In Indonesian rupiah · September")}
      </p>
      <ol className="mt-8 grid grid-cols-4 gap-3">
        {weeks.map((value, index) => (
          <li key={index} className="flex min-w-0 flex-col items-center">
            <span className="text-caption text-foreground" data-numeric>
              {amount.format(value)}
            </span>
            <div
              className="mt-3 flex h-32 w-full items-end justify-center border-b border-border sm:h-40"
              aria-hidden="true"
            >
              <div
                className="w-8 rounded-t-lg bg-primary sm:w-12"
                style={{ height: `${(value / scale) * 100}%` }}
              />
            </div>
            <span className="mt-3 text-center text-caption text-muted-foreground">
              {t(`Minggu ${index + 1}`, `Week ${index + 1}`)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
