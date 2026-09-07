/**
 * Angka dan tanggal dalam bahasa Indonesia. Satu tempat, supaya "12 Sep" tidak
 * ditulis dengan tiga cara berbeda di tiga halaman.
 */

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "—"
  if (bytes < 1024) return `${bytes} B`

  const units = ["KB", "MB", "GB"]
  let size = bytes / 1024
  let unit = 0

  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }

  return `${size.toFixed(size >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`
}

/** "1 mnt 15 dtk" — cara orang menyebut panjang voice note, bukan "75s". */
export function formatDuration(seconds: number, locale = "id-ID"): string {
  if (locale === "en-US") {
    if (seconds < 60) return `${seconds} sec`
    const minutes = Math.floor(seconds / 60)
    const rest = seconds % 60
    return rest ? `${minutes} min ${rest} sec` : `${minutes} min`
  }
  if (seconds < 60) return `${seconds} dtk`

  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60

  return rest ? `${minutes} mnt ${rest} dtk` : `${minutes} mnt`
}

export function formatDate(
  iso: string,
  timeZone?: string,
  locale = "id-ID"
): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso))
}

export function formatDateTime(
  iso: string,
  timeZone?: string,
  locale = "id-ID"
): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso))
}

export function formatRupiah(amount: number, locale = "id-ID"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount)
}
