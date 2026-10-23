import { readFile, writeFile, mkdir } from "node:fs/promises"
import { resolve, basename, dirname } from "node:path"
import { pathToFileURL } from "node:url"
import { stripVTControlCharacters } from "node:util"
import { loadScenarios } from "./support/scenario.ts"
import { E2E_ROOT } from "../support/env.ts"

const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]
  )
export function renderText(text, channel) {
  let safe = escape(text)
  if (channel === "telegram")
    safe = safe
      .replace(/&lt;(\/?)(b|i|u|s|code|pre)&gt;/g, "<$1$2>")
      .replace(/&amp;(lt|gt|amp|quot);/g, "&$1;")
  else safe = safe.replace(/\*([^*\n]+)\*/g, "<b>$1</b>")
  return safe.replaceAll("\n", "<br>")
}
function specs(suites) {
  return suites.flatMap((s) => [...(s.specs ?? []), ...specs(s.suites ?? [])])
}
export async function collect(report, resultDir, scenarios = loadScenarios()) {
  const records = []
  for (const spec of specs(report.suites ?? []))
    for (const t of spec.tests ?? []) {
      if (!t.results?.length || t.results.at(-1).status === "interrupted")
        continue
      const result = t.results.at(-1)
      const id = spec.title.match(/RSP-[A-Z]+-\d+/)?.[0]
      const scenario = scenarios.find((s) => s.id === id)
      let transcript
      const attachment = result.attachments?.find(
        (a) => a.name === "transcript"
      )
      if (attachment) {
        const buffer = attachment.body
          ? Buffer.from(attachment.body, "base64")
          : await readFile(resolve(resultDir, attachment.path))
        transcript = JSON.parse(buffer.toString())
      }
      const status =
        result.status === "skipped"
          ? "skipped"
          : result.status === "passed"
            ? "passed"
            : "failed"
      records.push({
        id,
        title: spec.title,
        section: id?.split("-")[1] ?? "OTHER",
        channel:
          transcript?.channel ??
          spec.title.match(/\[(whatsapp|telegram)\]/)?.[1] ??
          "unknown",
        source: transcript?.source ?? scenario?.source ?? "A",
        status,
        reason:
          scenario?.reason ??
          t.annotations?.find((a) => a.type === "skip-reason")?.description ??
          result.annotations?.find((a) => a.type === "skip")?.description,
        knownGaps: scenario?.knownGaps ?? [],
        duration: result.duration ?? 0,
        errors: (result.errors ?? []).map((e) => e.message ?? String(e)),
        transcript
      })
    }
  return records
}
export function summarize(records) {
  const totals = {
    total: records.length,
    passed: 0,
    failed: 0,
    skipped: 0,
    inputTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    recordedCostUsd: 0,
    estimatedTextUsd: 0,
    unknownPriceModels: []
  }
  const groups = new Map()
  const prices = {
    "gpt-5-nano": { input: 0.05, cached: 0.005, output: 0.4 },
    "gpt-4o-mini": { input: 0.15, cached: 0.075, output: 0.6 }
  }
  for (const r of records) {
    totals[r.status]++
    const key = `${r.id} [${r.channel}] ${r.transcript?.variant ?? ""}`
    const group = groups.get(key) ?? []
    group.push(r)
    groups.set(key, group)
    for (const usage of r.transcript?.usage ?? []) {
      const input = Number(usage.input_tokens ?? 0),
        output = Number(usage.output_tokens ?? 0),
        cached = Number(usage.cached_tokens ?? 0)
      totals.inputTokens += input
      totals.outputTokens += output
      totals.cachedTokens += cached
      if (usage.cost_micro_usd !== null)
        totals.recordedCostUsd += Number(usage.cost_micro_usd ?? 0) / 1e6
      const price = prices[usage.model]
      if (price)
        totals.estimatedTextUsd +=
          (Math.max(0, input - cached) * price.input +
            cached * price.cached +
            output * price.output) /
          1e6
      else if (input + output)
        totals.unknownPriceModels.push(usage.model ?? "unknown")
    }
  }
  totals.unknownPriceModels = [...new Set(totals.unknownPriceModels)]
  const flaky = [...groups]
    .filter(
      ([, rows]) =>
        rows[0].source !== "T" &&
        rows.some((r) => r.status === "passed") &&
        rows.some((r) => r.status === "failed")
    )
    .map(([name, rows]) => ({
      name,
      passed: rows.filter((r) => r.status === "passed").length,
      repeats: rows.length
    }))
  const breakdown = (key) =>
    Object.fromEntries(
      [...new Set(records.map((r) => r[key]))].sort().map((value) => [
        value,
        {
          passed: records.filter(
            (r) => r[key] === value && r.status === "passed"
          ).length,
          failed: records.filter(
            (r) => r[key] === value && r.status === "failed"
          ).length,
          skipped: records.filter(
            (r) => r[key] === value && r.status === "skipped"
          ).length
        }
      ])
    )
  return {
    ...totals,
    flaky,
    sections: breakdown("section"),
    channels: breakdown("channel")
  }
}
export function classify(record) {
  const dbFailures =
    record.transcript?.turns?.flatMap((t) => t.dbDiff ?? []) ?? []
  const messages =
    record.transcript?.turns?.flatMap((t) =>
      (t.failures ?? []).map((f) => f.message)
    ) ?? []
  const emptyDb = dbFailures.some(
    (d) => d.message === "jumlah baris tidak sesuai" && d.actual === 0
  )
  const gap = record.knownGaps
  const known = messages.filter(
    (m) =>
      (gap.includes("G6") &&
        /FREQ|RRULE|Berulang|tanggal|Jumat|Senin/.test(m)) ||
      (gap.includes("G3") && /Kategori/.test(m)) ||
      (gap.includes("G2") && /Prioritas|kerja/.test(m)) ||
      (gap.includes("G1") && /F-01|F-02|Judul|judul/.test(m)) ||
      (gap.includes("G8") && /F-16/.test(m)) ||
      (gap.includes("PO-2026-10-22") &&
        /silence|energy|rupiah|Rupiah|listirk|reply/.test(m))
  )
  const other = messages.filter((m) => !known.includes(m))
  const knownDbFailures = new Set()
  if (gap.includes("PO-2026-10-22"))
    for (const turn of record.transcript?.turns ?? []) {
      for (const failure of turn.dbDiff ?? []) {
        const ignoredInput =
          turn.expected?.noReply || turn.expected?.energyUnchanged
        const moneyDecision =
          ["RSP-HUM-033", "RSP-HUM-038"].includes(record.id) &&
          failure.table === "transactions"
        const correctedTypo =
          record.id === "RSP-HUM-045" &&
          failure.table === "items" &&
          /listirk/i.test(JSON.stringify(failure.expected)) &&
          turn.db?.items?.some((r) => r.title === "Bayar listrik")
        if (ignoredInput || moneyDecision || correctedTypo)
          knownDbFailures.add(failure)
      }
    }
  const knownDb = [...knownDbFailures].map((d) => `DB ${d.table}: ${d.message}`)
  const fresh = [
    ...other,
    ...dbFailures
      .filter((d) => !knownDbFailures.has(d))
      .map((d) => `DB ${d.table}: ${d.message}`),
    ...(emptyDb &&
    dbFailures.some(
      (d) =>
        d.message === "jumlah baris tidak sesuai" &&
        d.actual === 0 &&
        !knownDbFailures.has(d)
    )
      ? [
          "Tidak ada data tersimpan; kegagalan ini bukan sekadar format template"
        ]
      : [])
  ]
  if (!known.length && !knownDb.length && !fresh.length && record.errors.length)
    fresh.push(
      `Runner/infrastruktur: ${stripVTControlCharacters(record.errors[0]).slice(0, 600)}`
    )
  return { known: [...known, ...knownDb], fresh, gaps: gap }
}
export async function buildReport(
  input = resolve(E2E_ROOT, "reports/chat/results.json"),
  output = resolve(E2E_ROOT, "reports/chat/index.html")
) {
  const raw = JSON.parse(await readFile(input, "utf8"))
  const records = await collect(raw, dirname(input))
  const summary = summarize(records)
  const planned = loadScenarios().reduce(
    (count, s) =>
      count +
      s.channels.length *
        (s.repeat ?? (s.source === "T" ? 1 : 3)) *
        (s.variants?.length ?? 1),
    0
  )
  summary.runnerErrors = (raw.errors ?? []).map((e) => e.message ?? String(e))
  summary.validationRuns = raw.chatValidationRuns ?? []
  summary.planned = planned
  summary.notRun = Math.max(0, planned - records.length)
  const fixtureHtml = async (name) => {
    if (basename(name) !== name) return ""
    try {
      const data = await readFile(resolve(E2E_ROOT, "chat/fixtures", name))
      if (/\.(?:png|jpg)$/.test(name))
        return `<img class="media" alt="${escape(name)}" src="data:image/${name.endsWith("png") ? "png" : "jpeg"};base64,${data.toString("base64")}">`
      if (name.endsWith("ogg"))
        return `<audio controls src="data:audio/ogg;base64,${data.toString("base64")}"></audio>`
      return `<span class="file">📎 ${escape(name)}</span>`
    } catch {
      return `<span class="file">📎 ${escape(name)}</span>`
    }
  }
  const rows = []
  for (const r of records) {
    const bubbles = []
    for (const t of r.transcript?.turns ?? []) {
      if (t.role === "time") {
        bubbles.push(`<p class="time">${escape(t.text)}</p>`)
        continue
      }
      if (t.role === "user") {
        bubbles.push(
          `<div class="bubble user">${t.attachment ? await fixtureHtml(t.attachment) : ""}${escape(t.text).replaceAll("\n", "<br>")}</div>`
        )
        continue
      }
      for (const m of t.reply?.raw ?? [])
        bubbles.push(
          `<div class="bubble bot">${m.file ? `<span class="file">📎 ${escape(m.file.filename)} · ${m.file.size} bytes</span>` : ""}${renderText(m.text ?? m.caption ?? "", r.channel)}${m.reply_markup?.inline_keyboard?.map((line) => `<div class="actions">${line.map((b) => `<button disabled>${escape(b.text)}</button>`).join("")}</div>`).join("") ?? ""}</div>`
        )
      const failures = [
        ...(t.failures ?? []).map((f) => `<li>${escape(f.message)}</li>`),
        ...(t.dbDiff ?? []).map(
          (d) =>
            `<li>DB ${escape(d.table)}: ${escape(d.message)}<details><summary>Expected / actual</summary><pre>${escape(JSON.stringify({ expected: d.expected, actual: d.actual }, null, 2))}</pre></details></li>`
        )
      ]
      if (failures.length)
        bubbles.push(
          `<div class="failures"><ul>${failures.join("")}</ul></div>`
        )
    }
    const repair =
      r.source === "T"
        ? "template"
        : r.source === "A"
          ? "prompt"
          : "template + prompt"
    const classification = classify(r)
    rows.push(
      `<article data-status="${r.status}" data-channel="${r.channel}" data-source="${r.source}" data-section="${r.section}"><details ${r.status === "failed" ? "open" : ""}><summary><span class="badge ${r.status}">${r.status}</span> ${escape(r.title)}</summary><div class="meta">Sumber ${r.source} · Perbaiki di: ${repair} · ${(r.duration / 1000).toFixed(1)} detik · ${escape(r.knownGaps.join(", "))}</div>${r.reason ? `<p class="reason">Skip: ${escape(r.reason)}</p>` : ""}<div class="chat">${bubbles.join("")}</div>${r.status === "failed" ? `<details><summary>Temuan: ${classification.known.length} sesuai gap, ${classification.fresh.length} baru/perlu tinjau</summary><pre>${escape(JSON.stringify(classification, null, 2))}</pre></details><details><summary>Error runner</summary><pre>${escape(stripVTControlCharacters(r.errors.join("\n")))}</pre></details>` : ""}</details></article>`
    )
  }
  const table = (data) =>
    `<table><thead><tr><th>Bagian</th><th>Lulus</th><th>Gagal</th><th>Skip</th></tr></thead><tbody>${Object.entries(
      data
    )
      .map(
        ([key, val]) =>
          `<tr><td>${escape(key)}</td><td>${val.passed}</td><td>${val.failed}</td><td>${val.skipped}</td></tr>`
      )
      .join("")}</tbody></table>`
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Satsy Chat E2E</title><style>
  *{box-sizing:border-box}body{margin:0;background:#f5f4ef;color:#202823;font:15px/1.5 system-ui,sans-serif}main{max-width:1100px;margin:40px auto;padding:0 20px}h1{font-size:32px;margin-bottom:4px}.intro,.meta{color:#617166;overflow-wrap:anywhere}.totals{display:flex;gap:12px;flex-wrap:wrap;margin:24px 0}.stat{padding:16px 24px;background:white;border:1px solid #ddd;border-radius:10px}.stat b{font-size:28px;display:block}.tables{display:flex;gap:24px;flex-wrap:wrap}table{border-collapse:collapse;background:white;margin-bottom:24px}th,td{padding:7px 16px;border-bottom:1px solid #eee;text-align:left}nav{position:sticky;top:0;background:#f5f4efee;backdrop-filter:blur(8px);padding:16px 0;display:flex;gap:12px;flex-wrap:wrap;z-index:2}select,input{padding:8px;border:1px solid #ccd1cc;border-radius:6px}article{background:white;border:1px solid #ddd;border-radius:10px;margin:14px 0;padding:16px}summary{cursor:pointer;font-weight:600}.badge{display:inline-block;padding:2px 8px;border-radius:6px;margin-right:8px;font-size:12px}.passed{background:#e2f1e5;color:#256139}.failed{background:#fbe6e2;color:#9d3024}.skipped{background:#eee;color:#666}.meta{font-size:13px;margin-top:12px}.chat{max-width:680px;margin:20px auto;padding:20px;background:#eaece5;border-radius:12px;display:flex;flex-direction:column;gap:12px}.bubble{max-width:88%;padding:12px 16px;border-radius:12px;overflow-wrap:anywhere;white-space:normal;box-shadow:0 1px 1px #0001}.user{background:#d8f3c8;align-self:flex-end;border-top-right-radius:0}.bot{background:white;align-self:flex-start;border-top-left-radius:0}.file{display:block;padding:8px;background:#00000008;border-radius:6px}.media{display:block;width:100%;max-width:320px;max-height:260px;object-fit:contain;margin-bottom:8px}audio{max-width:100%}.actions{display:flex;gap:6px;margin-top:10px}.actions button{color:#176947;padding:8px;border:1px solid #b9ccbd;border-radius:6px;background:white}.failures{color:#9d3024;background:#fff1ee;border-left:3px solid #cf563c;font-size:13px;padding:6px 12px}.failures ul{padding-left:18px}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:420px;overflow:auto;font-size:12px;background:#f6f6f3;padding:12px}.time{text-align:center;color:#667;font-size:12px}.reason{color:#776039}[hidden]{display:none!important}footer{margin:24px 0;color:#617166;font-size:13px}
  </style></head><body><main><h1>Satsy · Chat E2E</h1><p class="intro">WhatsApp & Telegram · AI asli · ${escape(raw.stats?.startTime ?? "")} · ${escape(JSON.stringify(records.find((r) => r.transcript)?.transcript?.models ?? {}))}</p>${summary.runnerErrors.length ? `<div class="failures"><b>Run tidak selesai: kegagalan infrastruktur/runner</b><pre>${escape(summary.runnerErrors.join("\n"))}</pre></div>` : ""}<p>${summary.total} hasil tersedia dari ${summary.planned} test terencana; ${summary.notRun} belum dijalankan.</p>${summary.validationRuns.length ? `<p class="reason">Validasi: ${summary.validationRuns.map((r)=>escape(r.note)).join(" · ")}. Hasil awal dan pengulangan terdampak disimpan terpisah.</p>` : ""}<div class="totals">${[
    ["Total", summary.total],
    ["Lulus", summary.passed],
    ["Gagal", summary.failed],
    ["Skip", summary.skipped],
    ["Flaky groups", summary.flaky.length]
  ]
    .map(([label, n]) => `<div class="stat"><b>${n}</b>${label}</div>`)
    .join(
      ""
    )}</div><p>Token input: ${summary.inputTokens.toLocaleString("id-ID")} · output: ${summary.outputTokens.toLocaleString("id-ID")} · cached: ${summary.cachedTokens.toLocaleString("id-ID")}.</p><p>Estimasi teks yang tercatat: $${summary.estimatedTextUsd.toFixed(4)} USD. Ini batas bawah: panggilan router/vision/embedding/transkripsi yang tidak tersimpan di messages belum tercakup. Model tanpa harga: ${escape(summary.unknownPriceModels.join(", ") || "tidak ada")}.</p><details><summary>Harga dan batas estimasi</summary><p>Snapshot harga 23 Oktober 2026, per 1 juta token: GPT-5 nano input $0.05, cached $0.005, output $0.40; GPT-4o mini input $0.15, cached $0.075, output $0.60. <a href="https://developers.openai.com/api/docs/models/gpt-5-nano">GPT-5 nano</a> · <a href="https://developers.openai.com/api/docs/models/gpt-4o-mini">GPT-4o mini</a>. Model mengikuti .env developer, belum dibandingkan dengan konfigurasi produksi.</p></details><div class="tables">${table(summary.sections)}${table(summary.channels)}</div><details><summary>Flaky: lulus sebagian dari pengulangan</summary><pre>${escape(JSON.stringify(summary.flaky, null, 2))}</pre></details><nav><label><input type="checkbox" id="failed"> Hanya gagal</label><select id="channel"><option value="">Semua channel</option><option>whatsapp</option><option>telegram</option></select><select id="source"><option value="">Semua sumber</option><option>T</option><option>A</option><option>A→T</option></select><select id="section"><option value="">Semua bagian</option>${Object.keys(
    summary.sections
  )
    .map((s) => `<option>${s}</option>`)
    .join(
      ""
    )}</select><input id="search" placeholder="Cari ID / judul"></nav>${rows.join("")}<footer>Mandiri dan bisa dibuka offline. Tidak menggunakan CDN. Kegagalan produk tetap gagal; anotasi gap tidak mengubah status.</footer></main><script>function filter(){const failed=document.querySelector('#failed').checked;for(const card of document.querySelectorAll('article')){card.hidden=(failed&&card.dataset.status!=='failed')||['channel','source','section'].some(key=>{const value=document.getElementById(key).value;return value&&card.dataset[key]!==value})||!card.textContent.toLowerCase().includes(document.getElementById('search').value.toLowerCase())}}document.querySelectorAll('nav input,nav select').forEach(el=>el.addEventListener('input',filter))</script></body></html>`
  await mkdir(dirname(output), { recursive: true })
  await writeFile(output, html)
  const findings = records
    .filter((r) => r.status === "failed")
    .map((r) => ({
      id: r.id,
      channel: r.channel,
      title: r.title,
      ...classify(r)
    }))
  const grouped = new Map()
  for (const finding of findings) {
    const key = `${finding.id}/${finding.channel}`
    const current = grouped.get(key) ?? {
      id: finding.id,
      channel: finding.channel,
      failedRuns: 0,
      known: [],
      fresh: []
    }
    current.failedRuns++
    current.known = [...new Set([...current.known, ...finding.known])]
    current.fresh = [...new Set([...current.fresh, ...finding.fresh])]
    grouped.set(key, current)
  }
  const groupedFindings = [...grouped.values()]
  await writeFile(
    resolve(dirname(output), "summary.json"),
    JSON.stringify(
      {
        ...summary,
        findings,
        groupedFindings,
        skippedCases: records
          .filter((r) => r.status === "skipped")
          .map(({ id, channel, reason }) => ({ id, channel, reason }))
      },
      null,
      2
    )
  )
  await writeFile(
    resolve(dirname(output), "findings.md"),
    `# Chat E2E findings\n\nRunner errors: ${summary.runnerErrors.join("; ") || "none"}. Planned: ${summary.planned}; not run: ${summary.notRun}.\n\n${summary.passed} passed, ${summary.failed} failed, ${summary.skipped} skipped.\n\n## Known gaps\n\n${
      groupedFindings
        .filter((f) => f.known.length)
        .map(
          (f) =>
            `- ${f.id} [${f.channel}] (${f.failedRuns} failed runs): ${f.known.join("; ")}`
        )
        .join("\n") || "None observed."
    }\n\n## New / needs review\n\n${
      groupedFindings
        .filter((f) => f.fresh.length)
        .map(
          (f) =>
            `- ${f.id} [${f.channel}] (${f.failedRuns} failed runs): ${f.fresh.join("; ")}`
        )
        .join("\n") || "None observed."
    }\n\n## Flaky\n\n${summary.flaky.map((f) => `- ${f.name}: ${f.passed}/${f.repeats}`).join("\n") || "None observed."}\n\nText token estimate: $${summary.estimatedTextUsd.toFixed(4)} USD (lower bound; excludes unrecorded media/router calls).\n`
  )
  return summary
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const summary = await buildReport(
    process.argv[2] ? resolve(process.argv[2]) : undefined,
    process.argv[3] ? resolve(process.argv[3]) : undefined
  )
  console.log(JSON.stringify(summary, null, 2))
}
