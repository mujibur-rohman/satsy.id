import { readFileSync, readdirSync } from "node:fs"
import { resolve } from "node:path"
import { parse } from "yaml"
import { z } from "zod"
import { E2E_ROOT } from "../../support/env.ts"

export const ruleIds = Array.from(
  { length: 16 },
  (_, i) => `F-${String(i + 1).padStart(2, "0")}`
)
const fieldNames = {
  items: [
    "id",
    "kind",
    "title",
    "body",
    "due",
    "starts",
    "ends",
    "due_at",
    "ends_at",
    "all_day",
    "recurrence",
    "recurrence_until",
    "lead_minutes",
    "status",
    "priority",
    "tags",
    "deleted_at",
    "snoozed_until",
    "created_at"
  ],
  memories: [
    "id",
    "kind",
    "title",
    "summary",
    "content",
    "deleted_at",
    "source_attachment_id"
  ],
  transactions: [
    "id",
    "type",
    "title",
    "description",
    "merchant",
    "amount_idr",
    "category",
    "payment_source",
    "occurred_at",
    "status",
    "source_attachment_id",
    "deleted_at"
  ],
  budgets: [
    "id",
    "limit_idr",
    "category",
    "cadence",
    "active",
    "repeat_monthly",
    "period_start",
    "period_end",
    "deleted_at"
  ],
  attachments: [
    "id",
    "filename",
    "item_id",
    "extracted_text",
    "extraction_status",
    "description",
    "source_caption",
    "deleted_at",
    "source_message_id",
    "folder_id"
  ],
  preferences: ["persona"],
  users: ["locale", "timezone"]
} as const
export const tables = Object.keys(fieldNames) as (keyof typeof fieldNames)[]
const scalar = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
  z.array(z.string())
])
export const fields = z.record(z.string(), scalar)
const tableExpectation = z
  .object({
    count: z
      .object({ equals: z.number().int().nonnegative() })
      .catchall(scalar)
      .optional(),
    match: fields.optional(),
    matches: z.array(fields).optional(),
    delta: z.number().int().optional(),
    mutation: z.enum(["create", "update", "delete", "none"]).default("none"),
    // Only ingestion-generated document chunks may vary in count.
    ingestion: z.boolean().optional()
  })
  .strict()
const dbExpectation = z
  .object(
    Object.fromEntries(tables.map((t) => [t, tableExpectation.optional()]))
  )
  .strict()
  .superRefine((db, ctx) => {
    for (const table of tables) {
      const exp = db[table]
      for (const [index, row] of [
        exp?.match,
        ...(exp?.matches ?? []),
        exp?.count
      ].entries()) {
        for (const key of Object.keys(row ?? {}))
          if (
            key !== "equals" &&
            !(fieldNames[table] as readonly string[]).includes(key)
          )
            ctx.addIssue({
              code: "custom",
              message: `Unknown ${table} matcher field: ${key}`,
              path: [table, index, key]
            })
      }
    }
  })
export const replyExpectation = z
  .object({
    rules: z
      .array(
        z.string().refine((v) => ruleIds.includes(v), "Unknown format rule")
      )
      .default(["F-05", "F-10", "F-11", "F-12"]),
    heading: z.string().optional(),
    contains: z.array(z.string()).optional(),
    notContains: z.array(z.string()).optional(),
    lines: z.number().int().positive().optional(),
    maxLines: z.number().int().positive().optional(),
    maxBullets: z.number().int().positive().optional(),
    maxSentences: z.number().int().positive().optional(),
    maxEmoji: z.number().int().nonnegative().optional(),
    files: z.number().int().nonnegative().optional(),
    minBubbles: z.number().int().positive().optional(),
    bubbles: z.number().int().positive().optional(),
    listCount: z.number().int().nonnegative().optional(),
    listStart: z.number().int().positive().optional(),
    all: z.boolean().optional(),
    listKind: z
      .enum(["items", "memories", "transactions", "attachments"])
      .optional(),
    allowTimeless: z.boolean().optional(),
    card: z.boolean().optional(),
    badNews: z.boolean().optional(),
    insightFacts: z.array(z.string()).optional()
  })
  .strict()
const expectation = z
  .object({
    db: dbExpectation.optional(),
    reply: replyExpectation.optional(),
    noReply: z.boolean().optional(),
    energyUnchanged: z.boolean().optional()
  })
  .strict()
export const turnSchema = z
  .object({
    user: z.string().optional(),
    burst: z.array(z.string()).min(2).optional(),
    delayMs: z.number().nonnegative().optional(),
    attachment: z
      .object({ file: z.string(), caption: z.string().nullable().optional() })
      .strict()
      .optional(),
    replyTo: z.literal("previous").optional(),
    waTypeOverride: z
      .enum(["sticker", "location", "vcard", "reaction", "empty"])
      .optional(),
    forwarded: z.boolean().optional(),
    after: z
      .string()
      .regex(/^\d+h$/)
      .optional(),
    expect: expectation.default({})
  })
  .strict()
  .refine(
    (t) =>
      [
        t.user !== undefined,
        !!t.burst,
        !!t.attachment,
        !!t.waTypeOverride,
        !!t.after
      ].filter(Boolean).length === 1,
    "Turn must contain exactly one of user, burst, attachment, waTypeOverride, after"
  )
const seed = z
  .object({
    items: z.array(fields).optional(),
    memories: z.array(fields).optional(),
    transactions: z.array(fields).optional(),
    attachments: z
      .array(
        z
          .object({
            file: z.string(),
            filename: z.string().optional(),
            text: z.string().optional(),
            folder: z.string().optional()
          })
          .strict()
      )
      .optional(),
    energyEmpty: z.boolean().optional()
  })
  .strict()
export const scenarioSchema = z
  .object({
    id: z.string().regex(/^RSP-[A-Z]+-\d{3}$/),
    title: z.string().min(1),
    source: z.enum(["T", "A", "A→T"]),
    ref: z.string(),
    tags: z.array(z.enum(["smoke", "target", "later", "manual"])).default([]),
    reason: z.string().optional(),
    channels: z
      .array(z.enum(["whatsapp", "telegram"]))
      .min(1)
      .default(["whatsapp", "telegram"]),
    repeat: z.number().int().min(1).max(10).optional(),
    // Always runs inside an active group chat, even without E2E_CHAT_GROUP.
    chatType: z.literal("group").optional(),
    // Why the case cannot be replayed in a group (E2E_CHAT_GROUP=1).
    groupSkip: z.string().min(1).optional(),
    knownGaps: z.array(z.string()).default([]),
    user: z
      .object({
        persona: z.enum(["ringkas", "ramah", "tegas"]).optional(),
        locale: z.enum(["id-ID", "en-US"]).optional(),
        timezone: z.string().optional(),
        plan: z.enum(["free", "small", "pro", "max"]).optional()
      })
      .strict()
      .default({}),
    seed: seed.optional(),
    turns: z.array(turnSchema).min(1),
    variants: z
      .array(
        z
          .object({ name: z.string(), turns: z.array(turnSchema).min(1) })
          .strict()
      )
      .optional(),
    catalog: z
      .object({ input: z.string(), data: z.string(), reply: z.string() })
      .strict()
  })
  .strict()
  .superRefine((s, ctx) => {
    if (
      s.tags.some((tag) => ["target", "later", "manual"].includes(tag)) &&
      !s.reason
    )
      ctx.addIssue({
        code: "custom",
        message: "Skipped scenarios require a reason",
        path: ["reason"]
      })
  })
export type Scenario = z.infer<typeof scenarioSchema>
export type Turn = z.infer<typeof turnSchema>
export type DbExpectation = z.infer<typeof dbExpectation>
export type ReplyExpectation = z.infer<typeof replyExpectation>
export type TableName = (typeof tables)[number]
export type Row = Record<string, unknown>

export function loadScenarios(
  directory = resolve(E2E_ROOT, "chat/scenarios")
): Scenario[] {
  const result: Scenario[] = []
  for (const file of readdirSync(directory)
    .filter((f) => f.endsWith(".yaml"))
    .sort()) {
    try {
      result.push(
        ...z
          .array(scenarioSchema)
          .parse(parse(readFileSync(resolve(directory, file), "utf8")))
      )
    } catch (error) {
      throw new Error(`Invalid scenario file ${file}: ${String(error)}`)
    }
  }
  return result
}

export function validateCatalog(
  scenarios: Scenario[],
  catalog = readFileSync(
    resolve(E2E_ROOT, "../../docs/qa/test-case-chat.md"),
    "utf8"
  )
) {
  const expected = [...catalog.matchAll(/^\| (RSP-[A-Z]+-\d{3}) \|/gm)].map(
    (m) => m[1]
  )
  const actual = scenarios.map((s) => s.id)
  const missing = expected.filter((id) => !actual.includes(id))
  const duplicate = actual.filter((id, index) => actual.indexOf(id) !== index)
  const unknown = actual.filter((id) => !expected.includes(id))
  if (missing.length || duplicate.length || unknown.length)
    throw new Error(
      `Catalog mismatch\nMissing: ${missing.join(", ")}\nDuplicate: ${duplicate.join(", ")}\nUnknown: ${unknown.join(", ")}`
    )
  return {
    cases: expected.length,
    files: new Set(actual.map((id) => id.split("-")[1])).size
  }
}
