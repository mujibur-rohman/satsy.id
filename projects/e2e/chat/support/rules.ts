import type { Reply } from "./channels.ts"
import type { Channel } from "./chat-user.ts"
import type { ReplyExpectation, Row } from "./scenario.ts"
import { clock } from "./time.ts"

export interface RuleContext {
  channel: Channel
  persona: "ringkas" | "ramah" | "tegas"
  locale: string
  timezone: string
  userName?: string
  rows?: Row[]
  urls?: string[]
  facts?: string[]
  quotedId?: string
  changedIds?: string[]
  otherChangedIds?: string[]
  expected?: Partial<ReplyExpectation>
}
export interface RuleResult {
  rule: string
  message: string
}
export const plainText = (text: string) =>
  text
    .replace(/<\/?(?:b|i|u|s|code|pre)>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
const headings = (reply: Reply, ctx: RuleContext) =>
  reply.texts.flatMap((text) =>
    text
      .split("\n")
      .filter((line) =>
        ctx.channel === "telegram"
          ? /^<b>[^\n]+<\/b>$/.test(line)
          : /^\*[^*\n]+\*$/.test(line)
      )
  )
export const emojiCount = (text: string) =>
  [...text.matchAll(/\p{Extended_Pictographic}/gu)].length
export const sentenceCount = (text: string) =>
  text.trim() ? text.trim().split(/(?<=[.!?])\s+(?=[\p{Lu}\p{L}])/u).length : 0
const textOf = (reply: Reply, ctx: RuleContext) =>
  ctx.channel === "telegram"
    ? plainText(reply.texts.join("\n"))
    : reply.texts.join("\n").replace(/\*([^*]+)\*/g, "$1")
type Rule = (reply: Reply, ctx: RuleContext) => RuleResult[]
const fail = (rule: string, message: string): RuleResult[] => [
  { rule, message: `${rule}: ${message}` }
]

export const rules: Record<string, Rule> = {
  "F-01": (reply, ctx) => {
    const first = reply.texts[0]?.split("\n")[0] ?? ""
    const bold =
      ctx.channel === "telegram" ? /^<b>[^\n<>]+<\/b>$/u : /^\*[^*\n]+\*$/u
    const errors = bold.test(first)
      ? []
      : fail("F-01", "baris pertama harus judul tebal satu baris")
    if (
      ctx.channel === "telegram" &&
      reply.raw.some((m) => m.text && m.parse_mode !== "HTML")
    )
      errors.push(...fail("F-01", "Telegram harus mengirim parse_mode=HTML"))
    if (ctx.channel === "telegram" && /\*[^*]+\*/.test(first))
      errors.push(
        ...fail("F-01", "bold Markdown belum diubah ke HTML Telegram")
      )
    if (reply.texts.some((t) => t.split("\n").length > 12))
      errors.push(...fail("F-01", "kartu melebihi 12 baris"))
    return errors
  },
  "F-02": (reply, ctx) => {
    const lines = textOf(reply, ctx).split("\n")
    const titles = (ctx.rows ?? [])
      // Budgets have no title; their card names the category. A fact memory keeps
      // its label inside content ("Nomor rekening BCA: …"); a transaction card
      // may name the merchant or the description.
      .flatMap((r) => [r.title ?? r.summary ?? r.description ?? r.filename ?? r.category,
        r.merchant, typeof r.content === "string" && !r.summary ? r.content.split(":")[0] : undefined])
      .filter((t): t is string => typeof t === "string" && !!t.trim())
    if (lines[1] !== "") return fail("F-02", "baris kedua harus kosong")
    if (!titles.length)
      return fail("F-02", "tidak ada judul dari DB untuk memverifikasi kartu")
    return titles.some((title) => lines[2]?.includes(title))
      ? []
      : fail(
          "F-02",
          `baris ketiga tidak memuat judul DB persis: ${titles.join(" / ")}`
        )
  },
  "F-03": (reply, ctx) =>
    textOf(reply, ctx)
      .split("\n")
      .flatMap((line, i) => {
        if (/https?:\/\//.test(line)) return []
        const values = [
          ...line.matchAll(/(?:^|\s)(?:[\p{L}][\p{L}\s]{0,30}):\s*([^\n]*)/gu)
        ]
        if (values.some((m) => /^(?:null|undefined|-)?\s*$/i.test(m[1])))
          return fail("F-03", `field tanpa nilai di baris ${i + 1}: ${line}`)
        if ((line.match(/:\s/g) ?? []).length > 1)
          return fail("F-03", `lebih dari satu field di baris ${i + 1}`)
        return []
      }),
  "F-04": (reply, ctx) => {
    const text = textOf(reply, ctx)
    const errors = /\d{4}-\d{2}-\d{2}T|FREQ=|BYDAY=|RRULE:/.test(text)
      ? fail("F-04", "waktu/recurrence teknis tampil mentah")
      : []
    for (const row of ctx.rows ?? []) {
      for (const key of ["due_at", "ends_at"])
        if (row[key] && !row.all_day) {
          const value = clock(row[key], ctx.timezone, ctx.locale)
          // EN may render 12-hour clocks.
          const date = new Date(String(row[key]))
          const english = date.toLocaleTimeString("en-US", {
            timeZone: ctx.timezone,
            hour: "numeric",
            minute: "2-digit"
          })
          if (
            !text.includes(value) &&
            !(ctx.locale === "en-US" && text.includes(english))
          )
            errors.push(
              ...fail("F-04", `jam DB ${value} (${ctx.timezone}) tidak muncul`)
            )
        }
      if (typeof row.amount_idr === "number") {
        const amount = `Rp${new Intl.NumberFormat("id-ID").format(row.amount_idr)}`
        if (!text.includes(amount))
          errors.push(...fail("F-04", `nominal DB ${amount} tidak muncul`))
      }
    }
    return errors
  },
  "F-05": (reply, ctx) => {
    const tests = [
      /^\s*\|/m,
      /^\s*#{1,6}\s/m,
      /[{}]\s*"/,
      /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/i,
      /\b(?:create|update|delete|search|complete|snooze)_item\b/,
      /\b(?:save_memory|search_memory|create_financial_transaction|get_agenda|update_preferences)\b/,
      /\*\*/,
      /```/
    ]
    const text = reply.texts.join("\n")
    if (
      ctx.channel === "telegram" &&
      /<(?!\/?(?:b|i|u|s|code|pre|a)(?:\s|>))[^>]+>/i.test(text)
    )
      return fail(
        "F-05",
        "tag HTML Telegram yang tidak ter-escape atau tidak didukung"
      )
    return tests.flatMap((pattern) => {
      const match = pattern.exec(text)
      return match
        ? fail(
            "F-05",
            `ditemukan ${JSON.stringify(match[0])} di baris ${text.slice(0, match.index).split("\n").length}`
          )
        : []
    })
  },
  "F-06": (reply, ctx) => {
    const count = emojiCount(textOf(reply, ctx))
    const zero = ctx.persona === "ringkas" || ctx.expected?.badNews
    if (zero)
      return count === 0
        ? []
        : fail("F-06", `harus tanpa emoji, ditemukan ${count}`)
    if (ctx.expected?.card === false || !headings(reply, ctx).length) return []
    return count >= 2 && count <= 6
      ? []
      : fail("F-06", `kartu harus 2–6 emoji, ditemukan ${count}`)
  },
  "F-07": (reply, ctx) =>
    textOf(reply, ctx)
      .split("\n")
      .flatMap((line) =>
        [...line.matchAll(/https?:\/\/[^\s<>]+/g)].flatMap(([url]) => {
          if (!(ctx.urls ?? []).includes(url))
            return fail("F-07", `URL bukan dari data tersimpan: ${url}`)
          return line.trim() === url
            ? []
            : fail("F-07", `URL harus utuh pada baris sendiri: ${url}`)
        })
      ),
  "F-08": (reply, ctx) => {
    const text = textOf(reply, ctx)
    const errors = headings(reply, ctx).length
      ? fail("F-08", "klarifikasi/obrolan tidak boleh memakai kartu")
      : []
    if ((text.match(/\?/g) ?? []).length > 1)
      errors.push(...fail("F-08", "lebih dari satu pertanyaan"))
    const count = sentenceCount(text)
    if (count < 1 || count > (ctx.expected?.maxSentences ?? 3))
      errors.push(
        ...fail(
          "F-08",
          `harus 1–${ctx.expected?.maxSentences ?? 3} kalimat, ditemukan ${count}`
        )
      )
    return errors
  },
  "F-09": (reply, ctx) => {
    const text = textOf(reply, ctx)
    const entries = [
      ...text.matchAll(/^(\d+)\.\s+(.+)(?:\n(?!\d+\.|\n)[^\n]+)*/gm)
    ]
    const errors = headings(reply, ctx).length
      ? []
      : fail("F-09", "daftar memerlukan judul tebal")
    if (!entries.length)
      errors.push(...fail("F-09", "daftar bernomor tidak ditemukan"))
    const expected = ctx.expected
    if (!expected?.all && entries.length > 7)
      errors.push(...fail("F-09", "daftar default melebihi 7 item"))
    if (
      expected?.listCount !== undefined &&
      entries.length !== expected.listCount
    )
      errors.push(
        ...fail(
          "F-09",
          `jumlah item ${entries.length}, diharapkan ${expected.listCount}`
        )
      )
    const start = expected?.listStart ?? 1
    entries.forEach((e, i) => {
      if (Number(e[1]) !== start + i)
        errors.push(...fail("F-09", `nomor ${e[1]} seharusnya ${start + i}`))
      if (
        !expected?.allowTimeless &&
        !/\d{1,2}[.:]\d{2}|[Ss]eharian|[Aa]ll.day|[Tt]anpa (?:tenggat|deadline)|[Nn]o (?:due|deadline)|Rp[\d.]+/.test(
          e[0]
        )
      )
        errors.push(
          ...fail("F-09", `item ${e[1]} tidak memiliki waktu/nominal`)
        )
    })
    const available = ctx.rows?.length ?? 0
    if (
      !expected?.all &&
      available > 7 &&
      entries.length === 7 &&
      !new RegExp(`7 (?:dari|of) ${available}`).test(text)
    )
      errors.push(...fail("F-09", `harus menyebut 7 dari ${available}`))
    return errors
  },
  "F-10": (reply, ctx) => {
    if (ctx.locale === "en-US") return []
    const forbidden = {
      ringkas: /\b(?:aku|kamu|gue|gua|lo|lu|wkwk)\b/i,
      ramah: /\b(?:saya|anda|gue|gua|lo|lu)\b/i,
      tegas: /\b(?:saya|anda|aku|kamu)\b/i
    }[ctx.persona]
    const found = forbidden.exec(textOf(reply, ctx))
    return found
      ? fail(
          "F-10",
          `kata ganti ${found[0]} tidak sesuai persona ${ctx.persona}`
        )
      : []
  },
  "F-11": (reply, ctx) => {
    const text = textOf(reply, ctx)
    const errors =
      /ada lagi yang bisa (?:aku |saya )?(?:bantu|dibantu)|anything else (?:I can|can I) help/i.test(
        text
      )
        ? fail("F-11", "penutup otomatis ditemukan")
        : []
    if (
      ctx.userName &&
      text.toLowerCase().split(ctx.userName.toLowerCase()).length - 1 > 1
    )
      errors.push(...fail("F-11", "nama user disebut lebih dari sekali"))
    return errors
  },
  "F-12": (reply, ctx) => {
    const text = textOf(reply, ctx)
    const wrong =
      ctx.locale === "en-US"
        ? /\b(?:Pengingat|terpasang|tersimpan|tercatat|Waktu|Tenggat|Nominal|Kategori|Sumber|Diingatkan)\b/
        : /\b(?:Reminder set|Task saved|Event scheduled|Note saved|Expense recorded|Income recorded|When:|Due:|Amount:|Category:)\b/i
    const match = wrong.exec(text)
    return match
      ? fail("F-12", `label ${match[0]} tidak mengikuti locale ${ctx.locale}`)
      : []
  },
  "F-13": (reply, ctx) => {
    const lines = textOf(reply, ctx)
      .split("\n")
      .filter((l) => l.startsWith("💡"))
    if (lines.length > 1) return fail("F-13", "maksimal satu baris insight")
    const facts = [
      ...(ctx.facts ?? []),
      ...Object.values(ctx.rows ?? []).flatMap((r) =>
        Object.values(r).map(String)
      )
    ].join(" ")
    return lines.flatMap((line) =>
      [...line.matchAll(/\d+(?:[.,]\d+)*/g)].flatMap(([value]) =>
        facts.includes(value)
          ? []
          : fail("F-13", `angka insight ${value} tidak didukung data`)
      )
    )
  },
  "F-14": (reply, ctx) => {
    const text = textOf(reply, ctx)
    if (ctx.channel === "telegram")
      return reply.buttons.length > 0 &&
        reply.buttons.length <= 3 &&
        !text.includes("↩")
        ? []
        : fail("F-14", "Telegram harus 1–3 tombol dan tanpa baris aksi teks")
    const last = text.trim().split("\n").at(-1) ?? ""
    // WAHA's portable buttons use label: value, rather than native keyboards.
    const textualButtons = reply.texts
      .join("\n")
      .split("\n")
      .filter((l) => /^[^:]+:\s*(?:done|snooze1h|snooze1d):/.test(l))
    return (last.startsWith("↩") && last.split(" · ").length <= 3) ||
      (textualButtons.length > 0 && textualButtons.length <= 3)
      ? []
      : fail("F-14", "baris terakhir harus aksi, maksimal 3")
  },
  "F-15": (reply, ctx) =>
    ctx.quotedId &&
    ctx.changedIds?.includes(ctx.quotedId) &&
    !ctx.otherChangedIds?.length &&
    !/yang mana|which one/i.test(textOf(reply, ctx))
      ? []
      : fail("F-15", "aksi quote tidak hanya mengubah item yang dituju"),
  "F-16": (reply, ctx) =>
    headings(reply, ctx).length === 1 &&
    (textOf(reply, ctx).match(/^\d+\. /gm) ?? []).length >= 2
      ? []
      : fail("F-16", "hasil gabungan harus satu judul dan item bernomor")
}

export function checkRules(
  reply: Reply,
  ctx: RuleContext,
  ids: string[]
): RuleResult[] {
  return ids.flatMap((id) =>
    rules[id] ? rules[id](reply, ctx) : fail(id, "aturan tidak dikenal")
  )
}
