import { UI_FEATURES } from "@/lib/ui-features"
import type { Item } from "@/lib/api/types"

/**
 * How an event is dressed on the calendar: which tint its category gets, where
 * it came from, and whether its notes hide a meeting link.
 *
 * Only palette tints appear here. Text on a chip is always `text-foreground`
 * rather than a coloured label — the tint carries the category, the dot
 * repeats it for anyone who cannot see the tint, and contrast stays AA in both
 * themes without a per-tone calculation.
 */

export const EVENT_TONES = ["peach", "mint", "leaf", "honey"] as const
export type EventTone = (typeof EVENT_TONES)[number]

const TONE_CLASSES: Record<EventTone, { chip: string; dot: string }> = {
  peach: { chip: "bg-secondary", dot: "bg-primary" },
  mint: { chip: "bg-mint/15", dot: "bg-mint" },
  leaf: { chip: "bg-success-tint", dot: "bg-success" },
  honey: { chip: "bg-warning-tint", dot: "bg-warning" },
}

/**
 * The same category keeps the same tint every time it is drawn, on every
 * device, without storing a colour on the item. An untagged event stays peach,
 * which is the calendar's own colour.
 */
export function toneFor(tag: string | null | undefined): EventTone {
  if (!tag) return "peach"
  let hash = 0
  for (const character of tag.toLowerCase()) {
    hash = (hash * 31 + character.charCodeAt(0)) % 100000
  }
  return EVENT_TONES[hash % EVENT_TONES.length]
}

export function toneClasses(tone: EventTone) {
  return TONE_CLASSES[tone]
}

/**
 * The class the calendar grid tints itself with. It is a plain class rather
 * than utilities because react-big-calendar's own rules would otherwise win
 * on specificity, and one place in CSS is easier to keep in the palette than
 * a tint spread across four utilities.
 */
export function toneClassName(tone: EventTone) {
  return `rbc-tone-${tone}`
}

/** The tag an event is shown under. The first is the one the user typed first. */
export function categoryOf(item: Item): string | null {
  return item.tags[0] ?? null
}

export function eventTone(item: Item): EventTone {
  return toneFor(categoryOf(item))
}

const MEETING_HOSTS: Array<[RegExp, string]> = [
  [/(^|\.)meet\.google\.com$/, "Google Meet"],
  [/(^|\.)zoom\.(us|com)$/, "Zoom"],
  [/(^|\.)teams\.(microsoft|live)\.com$/, "Microsoft Teams"],
  [/(^|\.)whereby\.com$/, "Whereby"],
  [/(^|\.)meet\.jit\.si$/, "Jitsi"],
]

/**
 * The first link in the notes, named by where it goes.
 *
 * Events arrive from Google Calendar with the joining link buried in the
 * description, so the alternative to reading it out is asking the user to
 * scroll a notes field to get into their own meeting.
 */
export function meetingLink(item: Item): { url: string; label: string } | null {
  const match = item.body?.match(/https?:\/\/[^\s<>"')]+/)
  if (!match) return null

  let host: string
  try {
    host = new URL(match[0]).hostname.toLowerCase()
  } catch {
    return null
  }

  const known = MEETING_HOSTS.find(([pattern]) => pattern.test(host))
  return {
    url: match[0],
    label: known ? known[1] : host.replace(/^www\./, ""),
  }
}

export type EventSource = "google" | "chat" | "dashboard"

export function eventSource(item: Item): EventSource {
  if (item.createdBy === "system") return "google"
  if (item.createdBy === "ai") return "chat"
  return "dashboard"
}

export function sourceLabel(source: EventSource, english: boolean): string {
  if (source === "google")
    return UI_FEATURES.googleCalendar
      ? "Google Calendar"
      : english
        ? "Imported event"
        : "Acara impor"
  if (source === "chat") return english ? "From a chat" : "Dari chat"
  return english ? "Added here" : "Ditambah di sini"
}
