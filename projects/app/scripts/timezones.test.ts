import assert from "node:assert/strict"
import { describe, it } from "node:test"

const { timeZoneLabel, timeZoneOptions } = (await import(
  new URL("../lib/timezones.ts", import.meta.url).href
)) as typeof import("../lib/timezones")

const january = new Date("2030-01-15T00:00:00.000Z")

describe("time zone options", () => {
  it("includes every zone exposed by the runtime", () => {
    const options = timeZoneOptions("id-ID", undefined, january)
    const values = new Set(options.map((option) => option.value))

    for (const zone of Intl.supportedValuesOf("timeZone")) {
      assert.equal(values.has(zone), true, zone)
    }
  })

  it("keeps Indonesian zones first", () => {
    const values = timeZoneOptions("id-ID", undefined, january)
      .slice(0, 3)
      .map((option) => option.value)

    assert.deepEqual(values, ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"])
  })

  it("shows canonical IDs and offsets, including half-hour offsets", () => {
    assert.equal(timeZoneLabel("UTC", january), "UTC (UTC+00:00)")
    assert.equal(
      timeZoneLabel("Asia/Jakarta", january),
      "Jakarta, Asia (Asia/Jakarta, UTC+07:00)"
    )
    assert.equal(
      timeZoneLabel("Asia/Kolkata", january),
      "Kolkata, Asia (Asia/Kolkata, UTC+05:30)"
    )
  })

  it("retains a valid current alias missing from the canonical list", () => {
    const options = timeZoneOptions("en-US", "Asia/Kolkata", january)

    assert.equal(
      options.some((option) => option.value === "Asia/Kolkata"),
      true
    )
  })
})
