import { test, expect } from "@playwright/test"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { E2E_ROOT } from "../../support/env.ts"
const report = await import(
  pathToFileURL(resolve(E2E_ROOT, "chat/report.mjs")).href
)

test("report escapes user HTML while preserving supported bold", () => {
  expect(
    report.renderText("<img src=x onerror=alert(1)> *bold*", "whatsapp")
  ).toBe("&lt;img src=x onerror=alert(1)&gt; <b>bold</b>")
  expect(report.renderText("<b>Saved</b> &lt;img src=x&gt;", "telegram")).toBe(
    "<b>Saved</b> &lt;img src=x&gt;"
  )
})
test("flaky groups include partial passes only across the same variant/channel", () => {
  const row = {
    id: "RSP-GEN-001",
    channel: "telegram",
    source: "A",
    section: "GEN",
    transcript: { variant: "one", usage: [] }
  }
  const summary = report.summarize([
    { ...row, status: "passed" },
    { ...row, status: "failed" },
    { ...row, status: "failed" },
    { ...row, channel: "whatsapp", status: "passed" },
    { ...row, channel: "whatsapp", status: "skipped" }
  ])
  expect(summary.flaky).toEqual([
    { name: "RSP-GEN-001 [telegram] one", passed: 1, repeats: 3 }
  ])
  expect(summary.total).toBe(5)
  expect(summary.sections.GEN).toEqual({ passed: 2, failed: 2, skipped: 1 })
  expect(summary.channels.whatsapp).toEqual({ passed: 1, failed: 0, skipped: 1 })
})
test("HTML is self-contained and shows chat, rule failures and DB diffs", async () => {
  const dir = await mkdtemp(resolve(tmpdir(), "satsy-chat-report-"))
  try {
    const transcript = {
      id: "RSP-REM-001",
      source: "T",
      channel: "telegram",
      turns: [
        { role: "user", text: "<script>alert(1)</script>" },
        {
          role: "assistant",
          reply: {
            raw: [
              {
                text: "<b>Saved</b>",
                reply_markup: { inline_keyboard: [[{ text: "Done" }]] }
              }
            ]
          },
          failures: [{ rule: "F-05", message: "F-05: UUID" }],
          dbDiff: [
            {
              table: "items",
              message: "wrong title",
              expected: "Bayar listrik",
              actual: "Other"
            }
          ]
        }
      ],
      usage: [
        {
          model: "gpt-5-nano",
          input_tokens: 1000,
          output_tokens: 100,
          cached_tokens: 0
        }
      ]
    }
    const raw = {
      suites: [
        {
          specs: [
            {
              title: "RSP-REM-001 [telegram] #1",
              tests: [
                {
                  results: [
                    {
                      status: "failed",
                      attachments: [
                        {
                          name: "transcript",
                          body: Buffer.from(
                            JSON.stringify(transcript)
                          ).toString("base64")
                        }
                      ]
                    }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
    const { writeFile } = await import("node:fs/promises")
    const input = resolve(dir, "results.json"),
      output = resolve(dir, "index.html")
    await writeFile(input, JSON.stringify(raw))
    const summary = await report.buildReport(input, output)
    const html = await readFile(output, "utf8")
    expect(summary.failed).toBe(1)
    for (const expected of [
      "&lt;script&gt;",
      "F-05: UUID",
      "wrong title",
      "Bayar listrik",
      "<button disabled>Done</button>",
      'id="channel"',
      'id="source"'
    ])
      expect(html).toContain(expected)
    expect(html).not.toMatch(/<script src|<link.*stylesheet|<script>alert/)
    expect(html).not.toContain("undefined")
    const savedSummary = JSON.parse(
      await readFile(resolve(dir, "summary.json"), "utf8")
    )
    expect(savedSummary.estimatedTextUsd).toBeGreaterThan(0)
    expect(savedSummary.skipped).toBe(0)
    expect(savedSummary.skippedCases).toEqual([])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("report distinguishes PO DB findings from unrelated runner failures", () => {
  const known = report.classify({
    knownGaps: ["PO-2026-10-22"],
    errors: [],
    transcript: {
      turns: [
        {
          expected: { noReply: true },
          dbDiff: [{ table: "energy_usage", message: "energy changed" }]
        }
      ]
    }
  })
  expect(known.known).toEqual(["DB energy_usage: energy changed"])
  expect(known.fresh).toEqual([])
  const runner = report.classify({
    knownGaps: [],
    errors: ["column missing"],
    transcript: { turns: [] }
  })
  expect(runner.fresh).toEqual(["Runner/infrastruktur: column missing"])
})

test("a failed setup turn is not misclassified as a later PO silence gap", () => {
  const result = report.classify({
    id: "RSP-HUM-050",
    knownGaps: ["PO-2026-10-22"],
    errors: [],
    transcript: {
      turns: [
        {
          expected: { db: { items: { count: { equals: 1 } } } },
          dbDiff: [
            { table: "items", message: "jumlah baris tidak sesuai", actual: 0 }
          ]
        }
      ]
    }
  })
  expect(result.known).toEqual([])
  expect(result.fresh).toContain("DB items: jumlah baris tidak sesuai")
})
