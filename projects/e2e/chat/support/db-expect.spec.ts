import { test, expect } from "@playwright/test"
import { dbDiff, matcher, type Snapshot } from "./db-expect.ts"
const empty = (): Snapshot => ({
  items: [],
  memories: [],
  transactions: [],
  budgets: [],
  attachments: [],
  preferences: [],
  users: []
})
const now = new Date("2026-10-23T05:00:00Z")
const row = {
  id: "a",
  kind: "reminder",
  title: "Bayar listrik",
  due_at: new Date("2026-10-24T02:00:00Z"),
  deleted_at: null
}
test("counts, regex, exact date and user scope snapshots match", () => {
  const before = empty(),
    after = { ...empty(), items: [row] }
  expect(
    dbDiff(
      before,
      after,
      {
        items: {
          mutation: "create",
          count: { equals: 1 },
          match: { kind: "reminder", title: "/listrik/i", due: "besok 09:00" }
        }
      },
      "Asia/Jakarta",
      now
    )
  ).toEqual([])
  expect(matcher("abc", "/ABC/i", "Asia/Jakarta", now)).toBe(true)
})
test("unexpected duplicate rows and undeclared domain mutations fail", () => {
  const after = {
    ...empty(),
    items: [row, { ...row, id: "b" }],
    memories: [{ id: "memory", kind: "note", content: "unexpected" }]
  }
  const diff = dbDiff(
    empty(),
    after,
    {
      items: {
        mutation: "create",
        count: { equals: 1 },
        match: { title: "Bayar listrik" }
      }
    },
    "Asia/Jakarta",
    now
  )
  expect(diff.some((d) => d.table === "items")).toBe(true)
  expect(diff.some((d) => d.table === "memories")).toBe(true)
})
test("same-count silent edits fail, including changes to another item", () => {
  const before = {
    ...empty(),
    items: [row, { ...row, id: "b", title: "Obat" }]
  }
  const after = {
    ...empty(),
    items: [row, { ...row, id: "b", title: "Obat", status: "done" }]
  }
  expect(dbDiff(before, after, {}, "Asia/Jakarta", now)).not.toEqual([])
  expect(
    dbDiff(
      before,
      after,
      { items: { mutation: "update", match: { title: "Bayar listrik" } } },
      "Asia/Jakarta",
      now
    )
  ).not.toEqual([])
})
test("read access metadata is excluded, content is not", () => {
  const before = {
    ...empty(),
    memories: [{ id: "m", content: "42", access_count: 0 }]
  }
  expect(
    dbDiff(
      before,
      { ...empty(), memories: [{ id: "m", content: "42", access_count: 1 }] },
      {},
      "Asia/Jakarta",
      now
    )
  ).toEqual([])
  expect(
    dbDiff(
      before,
      { ...empty(), memories: [{ id: "m", content: "43", access_count: 1 }] },
      {},
      "Asia/Jakarta",
      now
    )
  ).not.toEqual([])
})
test("ingestion may only add document chunks linked to the same user's attachment", () => {
  const after = {
    ...empty(),
    attachments: [{ id: "file" }],
    memories: [
      { id: "m", kind: "document_chunk", source_attachment_id: "file" }
    ]
  }
  const expected = {
    attachments: { mutation: "create" as const, match: { id: "file" } },
    memories: { mutation: "none" as const, ingestion: true }
  }
  expect(dbDiff(empty(), after, expected, "Asia/Jakarta", now)).toEqual([])
  expect(
    dbDiff(
      empty(),
      {
        ...after,
        memories: [{ id: "m", kind: "fact", source_attachment_id: "file" }]
      },
      expected,
      "Asia/Jakarta",
      now
    )
  ).not.toEqual([])
})

test("gateway last_seen_at bookkeeping does not count as a business mutation", () => {
  const before = {
    ...empty(),
    users: [{ id: "u", locale: "id-ID", last_seen_at: null }]
  }
  const after = {
    ...empty(),
    users: [{ id: "u", locale: "id-ID", last_seen_at: new Date() }]
  }
  expect(dbDiff(before, after, {}, "Asia/Jakarta", now)).toEqual([])
  expect(
    dbDiff(
      before,
      { ...after, users: [{ ...after.users[0], locale: "en-US" }] },
      {},
      "Asia/Jakarta",
      now
    )
  ).not.toEqual([])
})
