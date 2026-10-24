import { sql } from "../../support/db.ts"
import {
  tables,
  type DbExpectation,
  type Row,
  type TableName
} from "./scenario.ts"
import { resolveTime, timeMatches } from "./time.ts"

export const tableNames: Record<TableName, string> = {
  items: "items",
  memories: "memories",
  transactions: "financial_transactions",
  budgets: "financial_budgets",
  attachments: "attachments",
  preferences: "user_preferences",
  users: "users"
}
export type Snapshot = Record<TableName, Row[]>
export interface DbFailure {
  table: string
  message: string
  expected: unknown
  actual: unknown
}
const aliases: Record<string, string> = {
  due: "due_at",
  starts: "due_at",
  ends: "ends_at"
}
const timeFields = new Set([
  "due_at",
  "ends_at",
  "recurrence_until",
  "occurred_at",
  "snoozed_until",
  "created_at"
])

export function matcher(
  actual: unknown,
  expected: unknown,
  zone: string,
  now: Date,
  key = ""
): boolean {
  if (typeof expected === "string") {
    if (expected === "@present")
      return actual !== null && actual !== undefined && actual !== ""
    if (expected === "@deleted") return actual !== null && actual !== undefined
    if (expected.startsWith("@date:")) {
      const target = resolveTime(expected.slice(6), zone, now)
      const date = actual instanceof Date ? actual : new Date(String(actual))
      const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      })
      return (
        Number.isFinite(date.getTime()) &&
        formatter.format(date) === formatter.format(target)
      )
    }
    const regex = /^\/(.*)\/([imu]*)$/.exec(expected)
    if (regex) return new RegExp(regex[1], regex[2]).test(String(actual ?? ""))
    if (timeFields.has(aliases[key] ?? key))
      return actual !== null && timeMatches(actual, expected, zone, now)
    // Capitalisation of a stored title is cosmetic ("Bayar WiFi" = "Bayar wifi").
    if (["title", "summary", "description"].includes(key) && typeof actual === "string")
      return actual.toLocaleLowerCase("id-ID") === expected.toLocaleLowerCase("id-ID")
  }
  return JSON.stringify(actual) === JSON.stringify(expected)
}
export function rowMatches(
  row: Row,
  fields: Row,
  table: TableName,
  zone: string,
  now: Date
): boolean {
  return Object.entries(fields)
    .filter(([key]) => key !== "equals")
    .every(([key, value]) => {
      const column =
        key === "title" && table === "memories"
          ? "summary"
          : key === "title" && table === "transactions"
            ? "description"
            : (aliases[key] ?? key)
      return matcher(row[column], value, zone, now, column)
    })
}
export async function snapshot(userId: string): Promise<Snapshot> {
  const entries = await Promise.all(
    tables.map(
      async (table) =>
        [
          table,
          (
            await sql(
              `select * from ${tableNames[table]} where ${table === "users" ? "id" : "user_id"}=$1 order by ${table === "preferences" ? "user_id" : "id"}`,
              [userId]
            )
          ).map(({ embedding: _embedding, ...row }) => row)
        ] as const
    )
  )
  return Object.fromEntries(entries) as Snapshot
}
const businessRow = (row: Row) =>
  Object.fromEntries(
    Object.entries(row).filter(
      ([key]) =>
        ![
          "updated_at",
          "last_accessed_at",
          "last_seen_at",
          "access_count",
          "embedding"
        ].includes(key)
    )
  )
export const sameBusinessRow = (a: Row | undefined, b: Row | undefined) =>
  JSON.stringify(a && businessRow(a)) === JSON.stringify(b && businessRow(b))
const idOf = (row: Row) => String(row.id ?? row.user_id)
export function dbDiff(
  before: Snapshot,
  after: Snapshot,
  expected: DbExpectation = {},
  zone: string,
  now: Date
): DbFailure[] {
  const failures: DbFailure[] = []
  for (const table of tables) {
    const exp = expected[table]
    const all = after[table]
    const active = all.filter((r) => !r.deleted_at)
    const patterns: Row[] = [exp?.match, ...(exp?.matches ?? [])].filter(
      (v) => v !== undefined
    )
    if (exp?.count) {
      const actual = active.filter((r) =>
        rowMatches(r, exp.count!, table, zone, now)
      ).length
      if (actual !== exp.count.equals)
        failures.push({
          table,
          message: "jumlah baris tidak sesuai",
          expected: exp.count,
          actual
        })
    }
    for (const pattern of patterns) {
      const pool = pattern.deleted_at ? all : active
      if (!pool.some((r) => rowMatches(r, pattern, table, zone, now)))
        failures.push({
          table,
          message: "baris yang diharapkan tidak ditemukan",
          expected: pattern,
          actual: pool
        })
    }
    if (
      exp?.delta !== undefined &&
      active.length - before[table].filter((r) => !r.deleted_at).length !==
        exp.delta
    )
      failures.push({
        table,
        message: "delta jumlah baris aktif tidak sesuai",
        expected: exp.delta,
        actual:
          active.length - before[table].filter((r) => !r.deleted_at).length
      })
    const ids = new Set([...before[table], ...all].map(idOf))
    for (const id of ids) {
      const old = before[table].find((r) => idOf(r) === id)
      const current = all.find((r) => idOf(r) === id)
      if (sameBusinessRow(old, current)) continue
      const mutation = !old
        ? "create"
        : !current || (!old.deleted_at && current.deleted_at)
          ? "delete"
          : "update"
      const candidate = mutation === "delete" ? old! : current!
      const allowedPattern = patterns.length
        ? patterns.some((p) => rowMatches(candidate, p, table, zone, now))
        : exp?.count
          ? rowMatches(candidate, exp.count, table, zone, now)
          : false
      // Ingestion may create multiple document chunks, but only for this user's attachments.
      const ingest =
        exp?.ingestion &&
        table === "memories" &&
        mutation === "create" &&
        current?.kind === "document_chunk" &&
        after.attachments.some((a) => a.id === current.source_attachment_id)
      if (
        exp?.mutation === "update" &&
        mutation === "update" &&
        allowedPattern &&
        old &&
        current
      ) {
        const declared = new Set(
          patterns.flatMap((p) =>
            Object.keys(p).map((key) =>
              key === "title" && table === "memories"
                ? "summary"
                : key === "title" && table === "transactions"
                  ? "description"
                  : (aliases[key] ?? key)
            )
          )
        )
        // Product bookkeeping may change alongside a requested mutation.
        for (const key of [
          "updated_at",
          "completed_at",
          "source_message_id",
          "source_action_key",
          "confidence",
          "provenance_snapshot",
          "embedding"
        ])
          declared.add(key)
        for (const key of Object.keys(businessRow(current)))
          if (
            !declared.has(key) &&
            JSON.stringify(old[key]) !== JSON.stringify(current[key])
          )
            failures.push({
              table,
              message: `kolom ${key} berubah tanpa ekspektasi`,
              expected: old[key],
              actual: current[key]
            })
      }
      if (!(ingest || (exp?.mutation === mutation && allowedPattern)))
        failures.push({
          table,
          message: `mutasi ${mutation} di luar ekspektasi (${id})`,
          expected: exp ?? "tidak berubah",
          actual: { before: old, after: current }
        })
    }
  }
  return failures
}

export function evidenceRows(
  after: Snapshot,
  expected: DbExpectation = {}
): Row[] {
  return tables.flatMap((table) =>
    expected[table] ? after[table].filter((r) => !r.deleted_at) : []
  )
}

/** Only declared, allowlisted columns can be inserted; values are always parameters. */
export async function seedRows(
  userId: string,
  table: TableName,
  rows: Row[],
  zone: string,
  now: Date
) {
  const allowed: Record<string, string[]> = {
    items: [
      "kind",
      "title",
      "body",
      "due_at",
      "ends_at",
      "all_day",
      "recurrence",
      "recurrence_until",
      "lead_minutes",
      "status",
      "priority",
      "tags",
      "created_at",
      "updated_at"
    ],
    memories: ["kind", "summary", "content", "created_at"],
    transactions: [
      "type",
      "amount_idr",
      "occurred_at",
      "occurred_timezone",
      "description",
      "merchant",
      "category",
      "payment_source",
      "status"
    ]
  }
  for (const row of rows) {
    const mapped: Row = Object.fromEntries(
      Object.entries(row).map(([key, value]) => {
        const column =
          key === "title" && table === "memories"
            ? "summary"
            : key === "title" && table === "transactions"
              ? "description"
              : (aliases[key] ?? key)
        if (!allowed[table]?.includes(column))
          throw new Error(`Unsupported seed column ${table}.${column}`)
        return [
          column,
          timeFields.has(column) && typeof value === "string"
            ? resolveTime(value, zone, now)
            : value
        ]
      })
    )
    if (table === "transactions") {
      mapped.occurred_timezone ??= zone
      mapped.occurred_at ??= now
    }
    const columns = Object.keys(mapped)
    await sql(
      `insert into ${tableNames[table]} (user_id,${columns.join(",")}) values ($1,${columns.map((_, i) => `$${i + 2}`).join(",")})`,
      [userId, ...Object.values(mapped)]
    )
  }
}
