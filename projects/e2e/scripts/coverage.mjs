/**
 * Which catalogue cases have a test (automated or marked manual), without
 * running anything.   npm run coverage [-- --missing]
 */
import { catalog, idsInSpecs } from "./catalog.mjs"

const cases = catalog()
const covered = idsInSpecs()
const bySheet = new Map()
for (const c of cases) {
  const row = bySheet.get(c.sheet) ?? { total: 0, covered: 0, missing: [] }
  row.total++
  if (covered.has(c.id)) row.covered++
  else row.missing.push(c)
  bySheet.set(c.sheet, row)
}

let total = 0
let done = 0
for (const [sheet, row] of bySheet) {
  total += row.total
  done += row.covered
  console.log(`${sheet.padEnd(26)} ${String(row.covered).padStart(3)}/${String(row.total).padEnd(3)}`)
  if (process.argv.includes("--missing")) {
    for (const c of row.missing) console.log(`    ${c.id} [${c.priority}] ${c.scenario}`)
  }
}
console.log(`${"total".padEnd(26)} ${String(done).padStart(3)}/${total}`)
