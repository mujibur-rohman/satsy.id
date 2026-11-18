import assert from "node:assert/strict"
import { test } from "node:test"
import { readFile } from "node:fs/promises"
import ts from "typescript"

const compile = (source) => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } }).outputText
const moduleUrl = (source) => `data:text/javascript;base64,${Buffer.from(compile(source)).toString("base64")}`
const agenda = moduleUrl(await readFile(new URL("../lib/agenda.ts", import.meta.url), "utf8"))
const source = (await readFile(new URL("../lib/finance.ts", import.meta.url), "utf8")).replace('from "./agenda"', `from "${agenda}"`)
const { financeBounds, financeRange, financeRangeLabel, parseFinanceAmount, financeCsv } = await import(moduleUrl(source))

test("report period uses readable calendar dates in the selected language", () => {
  assert.equal(financeRangeLabel("2026-09-01", "2026-09-30", "id-ID"), "1–30 September 2026")
  assert.equal(financeRangeLabel("2026-09-30", "2026-09-30", "id-ID"), "30 September 2026")
  assert.equal(financeRangeLabel("2026-09-01", "2026-09-30", "en-US"), "September 1 – 30, 2026")
})

test("month presets use account timezone even when UTC is still the previous month", () => {
  assert.deepEqual(financeRange("day", "Asia/Jakarta", new Date("2026-08-31T18:00:00Z")), { from: "2026-09-01", to: "2026-09-01" })
  assert.deepEqual(financeRange("month", "Asia/Jakarta", new Date("2026-08-31T18:00:00Z")), { from: "2026-09-01", to: "2026-09-30" })
  assert.deepEqual(financeRange("week", "Asia/Jakarta", new Date("2026-09-20T16:00:00Z")), { from: "2026-09-14", to: "2026-09-20" })
})

test("inclusive local dates become exclusive UTC boundaries including DST", () => {
  assert.deepEqual(financeBounds("2026-09-01", "2026-09-30", "Asia/Jakarta"), { from: "2026-08-31T17:00:00.000Z", to: "2026-09-30T17:00:00.000Z" })
  const range = financeBounds("2026-03-08", "2026-03-08", "America/New_York")
  assert.equal(Date.parse(range.to) - Date.parse(range.from), 23 * 3600000)
  assert.throws(() => financeBounds("2026-09-02", "2026-09-01", "Asia/Jakarta"))
})

test("amount parsing does not turn negative or fractional values into valid expenses", () => {
  assert.equal(parseFinanceAmount("35.000"), 35000)
  assert.equal(parseFinanceAmount("35000"), 35000)
  for (const invalid of ["-35000", "35,5", "35.5", "1e6", "0", "", "2147483648", "Rp35000"]) assert.equal(parseFinanceAmount(invalid), null)
})

test("formatted currency fields validate the canonical value without reinterpreting decimal fractions as thousands", () => {
  assert.equal(parseFinanceAmount("35000", { allowGrouping: false }), 35000)
  assert.equal(parseFinanceAmount("2147483647", { allowGrouping: false }), 2147483647)
  for (const invalid of ["35.000", "35.123", "35000.5", "-5000", "0", "", "2147483648"]) {
    assert.equal(parseFinanceAmount(invalid, { allowGrouping: false }), null)
  }
})

test("CSV escapes formulas and shows a readable local date and time without timezone", () => {
  const row = { occurredAt: "2026-08-31T18:00:00Z", type: "expense", amountIdr: 35000, merchant: '=HYPERLINK("bad")', category: "makanan", paymentSource: "cash, wallet\nline" }
  const csv = financeCsv([row], "Asia/Jakarta")
  assert.ok(csv.startsWith("\uFEFF"))
  assert.ok(csv.includes('"1 September 2026 pukul 01.00"'))
  assert.ok(csv.includes('"Tanggal dan jam"'))
  assert.ok(!csv.includes("zona_waktu"))
  assert.ok(!csv.includes("Asia/Jakarta"))
  assert.ok(csv.includes('"Pengeluaran"'))
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'))
  assert.ok(csv.includes('"cash, wallet\nline"'))
  assert.ok(csv.includes('"35000"'))
})
