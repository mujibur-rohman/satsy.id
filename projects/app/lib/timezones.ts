export interface TimeZoneOption {
  value: string
  label: string
}

const INDONESIAN_TIME_ZONES = [
  "Asia/Jakarta",
  "Asia/Makassar",
  "Asia/Jayapura",
] as const

// Used only by older browsers without `Intl.supportedValuesOf`.
const FALLBACK_TIME_ZONES = [
  ...INDONESIAN_TIME_ZONES,
  "Asia/Singapore",
  "Asia/Kuala_Lumpur",
  "Asia/Tokyo",
  "Asia/Dubai",
  "Europe/London",
  "America/New_York",
  "Australia/Sydney",
]

export function timeZoneOptions(
  locale: string,
  current?: string,
  at = new Date()
): TimeZoneOption[] {
  const supported =
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : FALLBACK_TIME_ZONES
  const priority = new Map<string, number>(
    INDONESIAN_TIME_ZONES.map((zone, index) => [zone, index])
  )
  const zones = [
    ...new Set([
      ...INDONESIAN_TIME_ZONES,
      "UTC",
      ...(current ? [current] : []),
      ...supported,
    ]),
  ]

  return zones
    .map((zone) => ({
      value: zone,
      label: timeZoneLabel(zone, at),
    }))
    .sort((a, b) => {
      const aPriority = priority.get(a.value)
      const bPriority = priority.get(b.value)

      if (aPriority !== undefined && bPriority !== undefined) {
        return aPriority - bPriority
      }
      if (aPriority !== undefined) return -1
      if (bPriority !== undefined) return 1

      return a.label.localeCompare(b.label, locale)
    })
}

export function timeZoneLabel(zone: string, at = new Date()): string {
  if (zone === "UTC") return "UTC (UTC+00:00)"

  const parts = zone.split("/").map((part) => part.replaceAll("_", " "))
  const city = parts.at(-1) ?? zone
  const region = parts.slice(0, -1).join(" / ")
  const place = region ? `${city}, ${region}` : city

  return `${place} (${zone}, ${utcOffset(zone, at)})`
}

function utcOffset(zone: string, at: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at)
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  )
  const representedAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  )
  const atWithoutMilliseconds = Math.floor(at.getTime() / 1000) * 1000
  const minutes = Math.round(
    (representedAsUtc - atWithoutMilliseconds) / 60_000
  )
  const sign = minutes < 0 ? "-" : "+"
  const absolute = Math.abs(minutes)
  const hours = Math.floor(absolute / 60)
    .toString()
    .padStart(2, "0")
  const remainder = (absolute % 60).toString().padStart(2, "0")

  return `UTC${sign}${hours}:${remainder}`
}
