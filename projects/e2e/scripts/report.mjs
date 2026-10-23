/**
 * Turns reports/results.json (written by the last `playwright test`) into
 * reports/latest.md: one line per catalogue case, grouped by sheet, with the
 * failures spelled out. This is the file to read after a run.
 *
 *   npm run report
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { ID_PATTERN, ROOT, catalog } from "./catalog.mjs"

const resultsPath = resolve(ROOT, "reports/results.json")
if (!existsSync(resultsPath)) {
  console.error("No reports/results.json yet. Run `npm test` first.")
  process.exit(1)
}
const results = JSON.parse(readFileSync(resultsPath, "utf8"))

/** id -> { status, title, project, error, attachments, reason } (worst result wins) */
const byId = new Map()
const unlinked = []
const RANK = { failed: 4, timedOut: 4, interrupted: 3, flaky: 2, passed: 1, skipped: 0 }

function visit(suite, titles = []) {
  for (const child of suite.suites ?? []) visit(child, [...titles, child.title])
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      const last = t.results?.at(-1)
      let status = last?.status ?? "skipped"
      if (t.status === "flaky") status = "flaky"
      const entry = {
        status,
        title: spec.title,
        file: spec.file,
        project: t.projectName,
        error: last?.error?.message?.split("\n").find((l) => l.trim())?.replace(/\x1b\[[0-9;]*m/g, "") ?? null,
        attachments: (last?.attachments ?? []).filter((a) => a.path).map((a) => a.path.replace(`${ROOT}/`, "")),
        reason: t.annotations?.find((a) => a.type === "manual" || a.type === "skip")?.description ?? null,
      }
      const ids = [...new Set([...spec.title.matchAll(ID_PATTERN)].map((m) => m[1]))]
      if (!ids.length) unlinked.push(entry)
      for (const id of ids) {
        const prev = byId.get(id)
        if (!prev || RANK[entry.status] > RANK[prev.status]) byId.set(id, entry)
      }
    }
  }
}
for (const suite of results.suites ?? []) visit(suite)

const ICON = { passed: "✅", failed: "❌", timedOut: "❌", interrupted: "⚠️", flaky: "🟡", skipped: "⏭️", none: "▫️" }
const cases = catalog()
const sheets = new Map()
for (const c of cases) {
  if (!sheets.has(c.sheet)) sheets.set(c.sheet, [])
  sheets.get(c.sheet).push(c)
}

const count = { passed: 0, failed: 0, flaky: 0, manual: 0, none: 0 }
const lines = []
const failures = []
for (const [sheet, list] of sheets) {
  lines.push(`\n### ${sheet}\n`)
  for (const c of list) {
    const r = byId.get(c.id)
    let state = r?.status ?? "none"
    if (state === "timedOut" || state === "interrupted") state = "failed"
    if (state === "skipped") count.manual++
    else count[state]++
    const note = state === "skipped" ? ` — _${r.reason ?? "skipped"}_` : state === "failed" ? " — see below" : ""
    lines.push(`- ${ICON[state]} **${c.id}** [${c.priority}] ${c.scenario}${note}`)
    if (state === "failed") failures.push({ c, r })
  }
}

const started = results.stats?.startTime ? new Date(results.stats.startTime) : new Date()
const out = [
  `# Hasil QA web — ${started.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}`,
  "",
  `| Lolos | Gagal | Flaky | Manual | Belum ada test |`,
  `|---|---|---|---|---|`,
  `| ${count.passed} | ${count.failed} | ${count.flaky} | ${count.manual} | ${count.none} |`,
  "",
  `Durasi ${Math.round((results.stats?.duration ?? 0) / 1000)} detik. Laporan HTML: \`npx playwright show-report reports/html\`. Email yang tertangkap: \`reports/mail/\`.`,
]
if (failures.length) {
  out.push("", "## Gagal", "")
  for (const { c, r } of failures) {
    out.push(`#### ${c.id} — ${c.scenario}`, "")
    out.push(`- Ekspektasi katalog: ${c.expected}`)
    out.push(`- Test: \`${r.file}\` › ${r.title} (${r.project})`)
    if (r.error) out.push(`- Error: \`${r.error.slice(0, 300)}\``)
    for (const a of r.attachments) out.push(`- Bukti: \`${a}\``)
    out.push("")
  }
}
const extraFailed = unlinked.filter((u) => ["failed", "timedOut"].includes(u.status))
if (extraFailed.length) {
  out.push("", "## Gagal (di luar katalog)", "")
  for (const u of extraFailed) out.push(`- ${u.file} › ${u.title}: \`${(u.error ?? "").slice(0, 200)}\``)
}
out.push("", "## Per test case", ...lines, "")

writeFileSync(resolve(ROOT, "reports/latest.md"), out.join("\n"))
console.log(out.slice(0, 7).join("\n"))
console.log(`\nFull report: reports/latest.md`)
process.exitCode = count.failed ? 1 : 0
