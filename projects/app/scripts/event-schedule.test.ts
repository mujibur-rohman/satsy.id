import test from "node:test"
import assert from "node:assert/strict"

const {
  storedRange,
  scheduleFromStored,
  storedFromSchedule,
  wallClock,
  calendarDay,
} = await import(new URL("../lib/event-schedule.ts", import.meta.url).href)

const at = (wall: string) => new Date(`${wall}:00`)

test("a month drag ends on the midnight after its last day", () => {
  // react-big-calendar reports the last day it covered, at that day's midnight.
  assert.deepEqual(
    storedRange(at("2026-09-03T00:00"), at("2026-09-05T00:00"), true),
    { start: "2026-09-03T00:00", end: "2026-09-06T00:00", allDay: true }
  )
})

test("dropping an all-day block lands on the same interval it was drawn as", () => {
  // The grid draws an all-day event ending a minute before midnight, so a
  // drop reports that minute back. It has to mean the same three days.
  assert.deepEqual(
    storedRange(at("2026-09-03T00:00"), at("2026-09-05T23:59"), true),
    { start: "2026-09-03T00:00", end: "2026-09-06T00:00", allDay: true }
  )
})

test("a drag across time slots keeps the clock it was drawn with", () => {
  assert.deepEqual(
    storedRange(at("2026-09-03T09:30"), at("2026-09-03T11:00"), false),
    { start: "2026-09-03T09:30", end: "2026-09-03T11:00", allDay: false }
  )
})

test("a click that selects no length still gets an hour", () => {
  assert.deepEqual(
    storedRange(at("2026-09-03T09:00"), at("2026-09-03T09:00"), false),
    { start: "2026-09-03T09:00", end: "2026-09-03T10:00", allDay: false }
  )
})

test("an all-day event is shown on its own days, not one past them", () => {
  assert.deepEqual(
    scheduleFromStored({
      start: "2026-09-03T00:00",
      end: "2026-09-06T00:00",
      allDay: true,
    }),
    {
      fromDay: "2026-09-03",
      toDay: "2026-09-05",
      startTime: "00:00",
      endTime: "00:00",
      allDay: true,
    }
  )
})

test("one all-day date stays one date", () => {
  const schedule = scheduleFromStored({
    start: "2026-09-03T00:00",
    end: "2026-09-04T00:00",
    allDay: true,
  })
  assert.equal(schedule.fromDay, "2026-09-03")
  assert.equal(schedule.toDay, "2026-09-03")
})

test("an event ending after midnight is one date, not two", () => {
  const schedule = scheduleFromStored({
    start: "2026-09-03T22:00",
    end: "2026-09-04T01:00",
    allDay: false,
  })
  assert.equal(schedule.fromDay, "2026-09-03")
  assert.equal(schedule.toDay, "2026-09-03")
  assert.equal(schedule.endTime, "01:00")
})

test("a conference that really does run for days keeps both dates", () => {
  const schedule = scheduleFromStored({
    start: "2026-09-03T09:00",
    end: "2026-09-05T17:00",
    allDay: false,
  })
  assert.equal(schedule.fromDay, "2026-09-03")
  assert.equal(schedule.toDay, "2026-09-05")
})

test("every shape survives a trip through the form and back", () => {
  const cases = [
    { start: "2026-09-03T09:00", end: "2026-09-03T10:30", allDay: false },
    { start: "2026-09-03T22:00", end: "2026-09-04T01:00", allDay: false },
    { start: "2026-09-03T09:00", end: "2026-09-05T17:00", allDay: false },
    { start: "2026-09-03T00:00", end: "2026-09-04T00:00", allDay: true },
    { start: "2026-09-03T00:00", end: "2026-09-06T00:00", allDay: true },
  ]

  for (const stored of cases) {
    assert.deepEqual(
      storedFromSchedule(scheduleFromStored(stored)),
      stored,
      `${stored.start} → ${stored.end}`
    )
  }
})

test("an end before its own start is pulled back to the start day", () => {
  assert.deepEqual(
    storedFromSchedule({
      fromDay: "2026-09-05",
      toDay: "2026-09-03",
      startTime: "09:00",
      endTime: "10:00",
      allDay: false,
    }),
    { start: "2026-09-05T09:00", end: "2026-09-05T10:00", allDay: false }
  )
})

test("wall clock reads the browser's own date, never UTC", () => {
  const date = new Date(2026, 8, 3, 9, 5)
  assert.equal(wallClock(date), "2026-09-03T09:05")
  assert.equal(calendarDay(date), "2026-09-03")
})
