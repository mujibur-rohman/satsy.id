import { inputToUtc, localInput } from "./agenda"
import type { FinancialTransaction } from "./api/types"

export const financeMoney = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})
export type FinancePreset = "week" | "month" | "quarter" | "custom"

export function addFinanceDays(day: string, amount: number) {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}

export function financeRange(
  preset: Exclude<FinancePreset, "custom">,
  timezone: string,
  now = new Date()
) {
  const today = localInput(now, timezone).slice(0, 10)
  const date = new Date(`${today}T12:00:00Z`)
  if (preset === "week") {
    const from = addFinanceDays(today, -((date.getUTCDay() + 6) % 7))
    return { from, to: addFinanceDays(from, 6) }
  }
  date.setUTCDate(1)
  if (preset === "quarter") date.setUTCMonth(date.getUTCMonth() - 2)
  const from = date.toISOString().slice(0, 10)
  date.setUTCMonth(date.getUTCMonth() + (preset === "quarter" ? 3 : 1))
  return { from, to: addFinanceDays(date.toISOString().slice(0, 10), -1) }
}

export function financeBounds(from: string, to: string, timezone: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
    to < from ||
    Date.parse(to) - Date.parse(from) > 3659 * 86400000
  )
    throw new Error("Pilih rentang tanggal yang valid, maksimal 10 tahun.")
  return {
    from: inputToUtc(`${from}T00:00`, timezone),
    to: inputToUtc(`${addFinanceDays(to, 1)}T00:00`, timezone),
  }
}

export function parseFinanceAmount(value: string) {
  // Accept digits and Indonesian thousands separators, never strip a minus or decimals silently.
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(value.trim())) return null
  const amount = Number(value.replaceAll(".", ""))
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 2147483647
    ? amount
    : null
}

export function financeCsv(rows: FinancialTransaction[], timezone: string) {
  const escape = (value: unknown) => {
    let text = String(value ?? "")
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text))
      text = `'${text}`
    return `"${text.replaceAll('"', '""')}"`
  }
  const header = [
    "tanggal",
    "zona_waktu",
    "jenis",
    "nominal_idr",
    "merchant_keterangan",
    "kategori",
    "sumber_pembayaran",
    "status",
  ]
  return (
    "\uFEFF" +
    [
      header,
      ...rows.map((row) => [
        localInput(new Date(row.occurredAt), timezone),
        timezone,
        row.type,
        row.amountIdr,
        row.merchant || row.description,
        row.category,
        row.paymentSource,
        row.status,
      ]),
    ]
      .map((row) => row.map(escape).join(","))
      .join("\r\n")
  )
}
