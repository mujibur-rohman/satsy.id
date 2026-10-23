import { expect, type Locator, type Page } from "@playwright/test"

/**
 * Small helpers for the app's own controls, so specs read like the steps in
 * the catalogue instead of like DOM plumbing.
 */

export const ZONE = "Asia/Jakarta"

/** Parts of a moment as the user's wall clock shows it. */
export function wallClock(date: Date, timeZone = ZONE) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  )
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: parts.hour,
    minute: parts.minute,
    ymd: `${parts.year}-${parts.month}-${parts.day}`,
  }
}

/** "Kamis, 22 Oktober 2026": how the calendar names a day button. */
export function dayLabel(date: Date, locale = "id-ID", timeZone = ZONE) {
  return new Intl.DateTimeFormat(locale, { timeZone, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date)
}

/** A day `days` from now at hh:mm Jakarta time, as a real instant. */
export function jakartaAt(days: number, hh: number, mm = 0): Date {
  const base = wallClock(new Date(Date.now() + days * 86_400_000))
  // Jakarta is UTC+7 with no DST.
  return new Date(Date.UTC(base.year, base.month - 1, base.day, hh - 7, mm))
}

/** Opens a date picker by its trigger and clicks the day. */
export async function pickDate(page: Page, trigger: Locator, date: Date) {
  // Clicking the day that is already selected changes nothing and leaves the
  // calendar open, so skip it.
  const shown = new Intl.DateTimeFormat("id-ID", { timeZone: ZONE, day: "numeric", month: "long", year: "numeric" }).format(date)
  if ((await trigger.innerText()).includes(shown)) return
  await trigger.click()
  const popover = page.getByRole("dialog").filter({ has: page.getByRole("grid") }).last()
  await expect(popover).toBeVisible()
  const { year, month } = wallClock(date)
  await popover.getByRole("combobox", { name: /Pilih tahun|Choose the Year/i }).selectOption(String(year))
  await popover.getByRole("combobox", { name: /Pilih bulan|Choose the Month/i }).selectOption({ index: month - 1 })
  // Today's button reads "Hari ini, Kamis, 22 Oktober 2026", so no ^ anchor.
  await popover.getByRole("button", { name: new RegExp(`${dayLabel(date)}$`) }).click()
  await expect(popover).toBeHidden()
}

/** A Base UI select: click the trigger, then the option. */
export async function choose(page: Page, trigger: Locator, option: string | RegExp) {
  await trigger.click()
  const item = page.getByRole("option", { name: option, exact: typeof option === "string" })
  // Long lists (60 minutes) open scrolled to the current value, with scroll
  // arrows over the edges; bring the option to the middle first.
  await item.evaluate((el) => el.scrollIntoView({ block: "center" }))
  await item.click()
  await expect(page.getByRole("listbox")).toBeHidden()
}

/** Sets the hour and minute selects that sit next to a date picker. */
export async function pickTime(page: Page, scope: Locator, hh: string, mm: string) {
  await choose(page, scope.getByRole("combobox", { name: /^(Jam|Hour)$/ }), hh)
  await choose(page, scope.getByRole("combobox", { name: /^(Menit|Minute)$/ }), mm)
}

/** The sonner toast with this text. */
export const toast = (page: Page, text: string | RegExp) =>
  page.getByRole("region", { name: /Notifications/ }).getByText(text)

/**
 * A pointer drag the way a person does it: press, nudge past the sensor's
 * activation distance, glide over, release. dnd-kit ignores Playwright's
 * one-step dragTo.
 */
export async function drag(page: Page, source: Locator, target: Locator, position: "center" | "top" = "center") {
  const from = await source.boundingBox()
  const to = await target.boundingBox()
  if (!from || !to) throw new Error("drag: source or target is not on screen")
  const startX = from.x + from.width / 2
  const startY = from.y + from.height / 2
  const endX = to.x + to.width / 2
  const endY = position === "top" ? to.y + 8 : to.y + to.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + 12, startY + 12, { steps: 4 })
  await page.mouse.move(endX, endY, { steps: 20 })
  await page.waitForTimeout(150)
  await page.mouse.move(endX, endY + 2, { steps: 2 })
  await page.mouse.up()
}

/**
 * Literal text where any space may be missing or non-breaking — split
 * elements ("13" + "dari 20") and Intl's NBSP after "Rp" both read fine.
 */
export const loose = (text: string) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&").replace(/ /g, "\\s*"))
