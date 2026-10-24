import { test, expect } from "@playwright/test"
import { resolveTime, timeMatches, midnightReason } from "./time.ts"
const now = new Date("2026-10-23T05:34:00Z")
test("relative calendar dates use the user's zone", () => {
  expect(resolveTime("besok 09:00", "Asia/Jakarta", now).toISOString()).toBe(
    "2026-10-24T02:00:00.000Z"
  )
  expect(resolveTime("besok 09:00", "Asia/Makassar", now).toISOString()).toBe(
    "2026-10-24T01:00:00.000Z"
  )
  expect(resolveTime("lusa 14:00", "Asia/Jakarta", now).toISOString()).toBe(
    "2026-10-25T07:00:00.000Z"
  )
  expect(resolveTime("senin depan 08:30", "Asia/Jakarta", now).toISOString()).toBe(
    "2026-10-26T01:30:00.000Z"
  )
})
test("month ends include leap years", () => {
  expect(
    resolveTime("akhir bulan", "Asia/Jakarta", new Date("2028-02-10T00:00:00Z")).toISOString()
  ).toBe("2028-02-28T17:00:00.000Z")
})
test("duration tolerance applies only to relative offsets", () => {
  expect(timeMatches("2026-10-23T05:45:59Z", "now+10m", "Asia/Jakarta", now)).toBe(true)
  expect(timeMatches("2026-10-23T05:46:01Z", "now+10m", "Asia/Jakarta", now)).toBe(false)
  expect(timeMatches("2026-10-24T02:00:01Z", "besok 09:00", "Asia/Jakarta", now)).toBe(false)
})
test("midnight guard is zone-aware and limited to relative-date cases", () => {
  const near = new Date("2026-10-23T16:50:00Z")
  expect(midnightReason({ user: "ingetin besok" }, "Asia/Jakarta", near)).toContain("midnight")
  expect(midnightReason({ user: "ingetin besok" }, "Asia/Makassar", near)).toBeUndefined()
  expect(midnightReason({ user: "halo" }, "Asia/Jakarta", near)).toBeUndefined()
})
test("invalid expressions and zones fail", () => {
  expect(() => resolveTime("sometime", "Asia/Jakarta", now)).toThrow("Unsupported")
  expect(() => resolveTime("besok 09:00", "Invalid/Zone", now)).toThrow("timezone")
})

test("nearest picks the earliest of h and h+12 still ahead today", () => {
  const tz = "Asia/Jakarta"
  const at = (iso: string) => new Date(iso)
  expect(resolveTime("nearest 08:00", tz, at("2026-10-23T08:00:00Z")).toISOString()).toBe("2026-10-23T13:00:00.000Z")
  expect(resolveTime("nearest 08:00", tz, at("2026-10-22T23:00:00Z")).toISOString()).toBe("2026-10-23T01:00:00.000Z")
  expect(resolveTime("nearest 08:00", tz, at("2026-10-23T14:00:00Z")).toISOString()).toBe("2026-10-24T01:00:00.000Z")
})

test("weekday ini includes today and, on Sunday, yesterday's Saturday", () => {
  const tz = "Asia/Jakarta"
  const saturday = new Date("2026-10-24T00:30:00Z")
  expect(resolveTime("sabtu ini 10:00", tz, saturday).toISOString()).toBe("2026-10-24T03:00:00.000Z")
  const sunday = new Date("2026-10-25T00:30:00Z")
  expect(resolveTime("sabtu ini 10:00", tz, sunday).toISOString()).toBe("2026-10-24T03:00:00.000Z")
})
