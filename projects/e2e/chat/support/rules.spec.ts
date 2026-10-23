import { test, expect } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { E2E_ROOT } from "../../support/env.ts"
import { asReply } from "./channels.ts"
import { checkRules, rules, type RuleContext } from "./rules.ts"

const ctx: RuleContext = {
  channel: "whatsapp",
  persona: "ramah",
  locale: "id-ID",
  timezone: "Asia/Jakarta",
  expected: { card: true }
}
function reply(text: string, telegram = false) {
  return asReply([
    {
      id: "1",
      sequence: 1,
      at: 1,
      text: telegram ? text.replace(/\*([^*]+)\*/g, "<b>$1</b>") : text,
      ...(telegram ? { parse_mode: "HTML" } : {})
    }
  ])
}
const catalog = readFileSync(
  resolve(E2E_ROOT, "../../docs/qa/test-case-chat.md"),
  "utf8"
)
  .split("## 3. Bentuk kartu per fitur")[1]
  .split("## 4. Test case")[0]
const examples = [...catalog.matchAll(/```\n([\s\S]*?)\n```/g)].map((m) => m[1])

for (const [index, text] of examples.entries()) {
  for (const channel of ["whatsapp", "telegram"] as const) {
    test(`catalogue §3 example ${index + 1} ${channel}`, () => {
      const r = reply(text, channel === "telegram")
      const base = { ...ctx, channel, urls: ["https://zoom.us/j/123"] }
      const ids = ["F-03", "F-05", "F-07", "F-10", "F-11", "F-12"]
      if (text.startsWith("*")) ids.push("F-01")
      else if (!text.includes("\n")) ids.push("F-08")
      expect(checkRules(r, base, ids)).toEqual([])
    })
  }
}

for (const [name, text, id] of [
  ["double asterisk", "**Saved**", "F-05"],
  ["UUID", "ID 3f2a0000-1234-5678-9abc-123456789012", "F-05"],
  ["tool name", "create_item berhasil", "F-05"],
  ["JSON", '{"id":"abc"}', "F-05"],
  ["table", "| Nama | Jam |", "F-05"],
  ["heading", "# Saved", "F-05"],
  ["raw RRULE", "🔁 Berulang: FREQ=DAILY", "F-04"],
  ["ISO clock", "2026-10-23T09:00:00Z", "F-04"],
  ["two questions", "Pagi atau malam? Mau yang mana?", "F-08"],
  ["empty field", "🗓️ Waktu: ", "F-03"],
  ["null field", "🗓️ Waktu: null", "F-03"]
] as const)
  test(`rejects ${name}`, () =>
    expect(rules[id](reply(text), ctx).length).toBeGreaterThan(0))

test("title and user-zone clock are grounded in DB", () => {
  const r = reply(
    "*⏰ Pengingat terpasang*\n\nBayar listrik\n🗓️ Waktu: 09.00\n🔔 Diingatkan: 30 menit sebelumnya"
  )
  const grounded = {
    ...ctx,
    rows: [{ title: "Bayar listrik", due_at: "2026-10-24T02:00:00Z" }]
  }
  expect(checkRules(r, grounded, ["F-01", "F-02", "F-04", "F-06"])).toEqual([])
  expect(
    rules["F-02"](r, { ...grounded, rows: [{ title: "Judul lain" }] })
  ).not.toEqual([])
  expect(
    rules["F-04"](r, { ...grounded, timezone: "Asia/Makassar" })
  ).not.toEqual([])
})
test("emoji and pronouns follow the Ajudan persona", () => {
  const aide = { ...ctx, persona: "ringkas" as const }
  expect(
    checkRules(reply("Pengingat sudah saya simpan untuk Anda."), aide, [
      "F-06",
      "F-10"
    ])
  ).toEqual([])
  expect(rules["F-06"](reply("⏰ Sudah disimpan"), aide)).not.toEqual([])
  expect(rules["F-10"](reply("Oke gue simpan"), aide)).not.toEqual([])
})
test("links require tool evidence and their own line", () => {
  expect(
    rules["F-07"](reply("https://example.com"), {
      ...ctx,
      urls: ["https://example.com"]
    })
  ).toEqual([])
  expect(
    rules["F-07"](reply("Klik https://example.com"), {
      ...ctx,
      urls: ["https://example.com"]
    })
  ).not.toEqual([])
  expect(rules["F-07"](reply("https://invented.test"), ctx)).not.toEqual([])
})
test("lists honor pagination, dates and explicit all requests", () => {
  const text =
    "*🗓️ Agenda*\n\n" +
    Array.from(
      { length: 10 },
      (_, i) => `${i + 1}. Item ${i + 1}\n   09.00`
    ).join("\n")
  expect(
    rules["F-09"](reply(text), {
      ...ctx,
      expected: { all: true, listCount: 10 }
    })
  ).toEqual([])
  expect(rules["F-09"](reply(text), ctx)).not.toEqual([])
  expect(
    rules["F-09"](reply("*📌 Tugas*\n\n8. Tugas delapan\n   09.00"), {
      ...ctx,
      expected: { listStart: 8, listCount: 1 }
    })
  ).toEqual([])
})
test("English labels and repeated names/automatic closers are rejected", () => {
  expect(
    rules["F-12"](reply("*Pengingat terpasang*"), { ...ctx, locale: "en-US" })
  ).not.toEqual([])
  expect(
    rules["F-11"](reply("Rina, terima kasih Rina"), {
      ...ctx,
      userName: "Rina"
    })
  ).not.toEqual([])
  expect(rules["F-11"](reply("Ada lagi yang bisa dibantu?"), ctx)).not.toEqual(
    []
  )
})
test("Telegram bold is checked on actual HTML payload", () => {
  expect(
    rules["F-01"](reply("*⏰ Pengingat terpasang*"), {
      ...ctx,
      channel: "telegram"
    })
  ).not.toEqual([])
  expect(
    rules["F-01"](reply("*⏰ Pengingat terpasang*", true), {
      ...ctx,
      channel: "telegram"
    })
  ).toEqual([])
})
test("target insights, buttons, quote and combined cards have executable checks", () => {
  expect(
    rules["F-13"](reply("💡 Total 620000"), { ...ctx, facts: ["620000"] })
  ).toEqual([])
  expect(
    rules["F-13"](reply("💡 Total 700000"), { ...ctx, facts: ["620000"] })
  ).not.toEqual([])
  expect(
    rules["F-14"](reply("*Saved*\n\nItem\n↩️ Balas: batal · geser"), ctx)
  ).toEqual([])
  const keyboard = asReply([
    {
      id: "1",
      at: 1,
      sequence: 1,
      text: "<b>Saved</b>",
      reply_markup: {
        inline_keyboard: [[{ text: "Done", callback_data: "done:1" }]]
      }
    }
  ])
  expect(rules["F-14"](keyboard, { ...ctx, channel: "telegram" })).toEqual([])
  expect(
    rules["F-15"](reply("Selesai"), {
      ...ctx,
      quotedId: "item-1",
      changedIds: ["item-1"],
      otherChangedIds: []
    })
  ).toEqual([])
  expect(
    rules["F-15"](reply("yang mana?"), {
      ...ctx,
      quotedId: "item-1",
      changedIds: ["item-1"]
    })
  ).not.toEqual([])
  expect(
    rules["F-16"](reply("*📅 2 jadwal tersimpan*\n\n1. A\n2. B"), ctx)
  ).toEqual([])
  expect(rules["F-16"](reply("*A*\n\n*B*"), ctx)).not.toEqual([])
})

test("Telegram refuses raw unsupported HTML, escaped user text stays safe", () => {
  expect(
    rules["F-05"](reply("<img src=x onerror=alert(1)>"), {
      ...ctx,
      channel: "telegram"
    })
  ).not.toEqual([])
  expect(
    rules["F-05"](reply("&lt;img src=x&gt;"), { ...ctx, channel: "telegram" })
  ).toEqual([])
})
