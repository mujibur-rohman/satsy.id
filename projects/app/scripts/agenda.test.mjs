import assert from "node:assert/strict"
import { test } from "node:test"
import ts from "typescript"
import { readFile } from "node:fs/promises"

const source = await readFile(new URL("../lib/agenda.ts", import.meta.url), "utf8")
// ESNext, or the default ES5 target quietly rewrites spreads over iterators
// into something that yields nothing, and the tests grade code Next never runs.
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } })
const { inputToUtc, localInput, agendaGroup, buildRecurrence, parseRecurrence, describeRecurrence, repeatDefaults, describeLead } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`)

test("form interprets the account timezone independently of the device", () => {
  assert.equal(inputToUtc("2026-09-07T09:00", "Asia/Jakarta"), "2026-09-07T02:00:00.000Z")
  assert.equal(inputToUtc("2026-09-07T09:00", "Asia/Makassar"), "2026-09-07T01:00:00.000Z")
  assert.equal(inputToUtc("2026-09-07T09:00", "Asia/Jayapura"), "2026-09-07T00:00:00.000Z")
})
test("today switches at account midnight", () => {
  const item = { status: "active", dueAt: "2026-09-06T17:30:00Z" }
  assert.equal(agendaGroup(item, new Date("2026-09-06T18:00:00Z"), "Asia/Jakarta"), "today")
  assert.equal(agendaGroup(item, new Date("2026-09-07T17:00:00Z"), "Asia/Jakarta"), "overdue")
})
test("snoozed reminders follow snooze time instead of the old due date", () => {
  const item = { status: "snoozed", dueAt: "2026-09-05T02:00:00Z", snoozedUntil: "2026-09-08T02:00:00Z" }
  assert.equal(agendaGroup(item, new Date("2026-09-07T02:00:00Z"), "Asia/Jakarta"), "upcoming")
  assert.equal(agendaGroup({ status: "active", dueAt: null }, new Date(), "Asia/Jakarta"), "unscheduled")
})
test("daylight saving gaps are rejected instead of silently changing the time", () => {
  assert.throws(() => inputToUtc("2026-03-08T02:30", "America/New_York"))
  const utc = inputToUtc("2026-07-07T09:00", "America/New_York")
  assert.equal(localInput(new Date(utc), "America/New_York"), "2026-07-07T09:00")
})

test("repetition survives a round trip through RRULE", () => {
  const cases = [
    [{ freq: "none" }, null],
    [{ freq: "daily" }, "FREQ=DAILY"],
    [{ freq: "yearly" }, "FREQ=YEARLY"],
    [{ freq: "weekly", days: ["MO", "TH"] }, "FREQ=WEEKLY;BYDAY=MO,TH"],
    [{ freq: "weekly", days: [] }, "FREQ=WEEKLY"],
    [{ freq: "monthly", day: 25 }, "FREQ=MONTHLY;BYMONTHDAY=25"],
    [{ freq: "monthly", day: null }, "FREQ=MONTHLY"],
  ]
  for (const [repeat, rule] of cases) {
    assert.equal(buildRecurrence(repeat), rule)
    assert.deepEqual(parseRecurrence(rule), repeat)
  }
})
test("a rule the form cannot express is carried through untouched", () => {
  for (const rule of ["FREQ=WEEKLY;INTERVAL=2", "FREQ=MONTHLY;BYDAY=2TU", "FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=19", "FREQ=YEARLY;BYMONTHDAY=19", "FREQ=YEARLY;BYDAY=MO", "FREQ=YEARLY;INTERVAL=2", "FREQ=DAILY;COUNT=3"]) {
    const repeat = parseRecurrence(rule)
    assert.equal(repeat.freq, "custom")
    assert.equal(buildRecurrence(repeat), rule)
  }
})
test("repetition reads the way it would be said", () => {
  assert.equal(describeRecurrence(null), null)
  assert.equal(describeRecurrence("FREQ=DAILY"), "Setiap hari")
  assert.equal(describeRecurrence("FREQ=WEEKLY;BYDAY=MO,TH"), "Setiap Senin, Kamis")
  assert.equal(describeRecurrence("FREQ=MONTHLY;BYMONTHDAY=25"), "Setiap tanggal 25")
  assert.equal(describeRecurrence("FREQ=YEARLY"), "Setiap tahun")
  assert.equal(describeRecurrence("FREQ=YEARLY", "en-US"), "Every year")
  assert.equal(describeRecurrence("FREQ=YEARLY;BYMONTH=8;BYMONTHDAY=12"), "Setiap tahun")
  assert.equal(describeRecurrence("RRULE:FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=19", "en-US"), "Every year")
  assert.equal(describeRecurrence("FREQ=MONTHLY;BYDAY=2TU"), "Setiap bulan")
  assert.equal(describeRecurrence("FREQ=YEARLY;INTERVAL=2"), "Setiap 2 tahun")
  assert.equal(describeRecurrence("FREQ=WEEKLY;INTERVAL=2", "en-US"), "Every 2 weeks")
})
test("weekly and monthly defaults follow the date in the form", () => {
  // 2026-09-07 is a Monday.
  assert.deepEqual(repeatDefaults("2026-09-07T09:00"), { weekday: "MO", monthday: 7 })
  assert.deepEqual(repeatDefaults("2026-09-13T21:30"), { weekday: "SU", monthday: 13 })
})

test("ancang-ancang dibaca seperti orang menyebutnya", () => {
  assert.equal(describeLead(null), null)
  assert.equal(describeLead(0), null)
  assert.equal(describeLead(15), "15 menit sebelumnya")
  assert.equal(describeLead(60), "1 jam sebelumnya")
  assert.equal(describeLead(1440), "1 hari sebelumnya")
  assert.equal(describeLead(2880), "2 hari sebelumnya")
  assert.equal(describeLead(45), "45 menit sebelumnya")
})
