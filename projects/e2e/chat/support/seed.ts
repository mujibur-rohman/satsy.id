import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { randomUUID, createHash } from "node:crypto"
import { sql } from "../../support/db.ts"
import { E2E_ROOT, URLS } from "../../support/env.ts"
import { mintSessionToken, SESSION_COOKIE } from "../../support/session.ts"
import { seedRows } from "./db-expect.ts"
import type { Scenario } from "./scenario.ts"
import { energyUserId, type ChatContext } from "./chat-user.ts"
import { chatEnv } from "./env.ts"

export async function seedScenario(ctx: ChatContext, seed: Scenario["seed"], now: Date) {
  if (!seed) return
  for (const table of ["items", "memories", "transactions"] as const)
    await seedRows(ctx.user.id, table, seed[table] ?? [], ctx.timezone, now)
  if (seed.memories?.length) await embedSeededMemories(ctx.user.id)
  for (const attachment of seed.attachments ?? []) {
    const bytes = await readFile(resolve(E2E_ROOT, "chat/fixtures", attachment.file))
    const key = `${ctx.user.id}/e2e/${randomUUID()}/${attachment.file}`
    const mime = attachment.file.endsWith("pdf") ? "application/pdf" : "image/jpeg"
    const response = await fetch(`${URLS.mail}/s3/satsy-e2e/${key}`, {
      method: "PUT",
      body: bytes,
      headers: { "content-type": mime }
    })
    if (!response.ok) throw new Error(`Cannot seed file storage: ${response.status}`)
    let folderId: string | null = null
    if (attachment.folder) {
      const [folder] = await sql("insert into folders (user_id,name) values ($1,$2) returning id", [
        ctx.user.id,
        attachment.folder
      ])
      folderId = String(folder.id)
    }
    await sql(
      "insert into attachments (user_id, storage_key, filename, mime_type, size_bytes, sha256, extraction_status, extracted_text, folder_id) values ($1,$2,$3,$4,$5,$6,'done',$7,$8)",
      [
        ctx.user.id,
        key,
        attachment.filename ?? attachment.file,
        mime,
        bytes.length,
        createHash("sha256").update(bytes).digest("hex"),
        attachment.text ?? "Dokumen sintetis QA",
        folderId
      ]
    )
  }
  if (seed.energyEmpty) {
    // A group spends its owner's energy, so the owner is the one emptied.
    const payer = energyUserId(ctx)
    const response = await fetch(`${URLS.api}/energy`, {
      headers: { cookie: `${SESSION_COOKIE}=${mintSessionToken(payer)}` }
    })
    if (!response.ok) throw new Error(`Cannot read energy cycle: ${response.status}`)
    const summary = await response.json()
    await sql(
      "insert into energy_usage(user_id,period,spent) values($1,$2,$3) on conflict(user_id,period) do update set spent=excluded.spent",
      [payer, summary.period, summary.limit + summary.purchased]
    )
  }
}

export async function ageHistory(userId: string, hours: number) {
  await sql("update messages set created_at=created_at-($2 * interval '1 hour') where user_id=$1", [
    userId,
    hours
  ])
  await sql(
    "update agent_turns set created_at=created_at-($2 * interval '1 hour'), completed_at=completed_at-($2 * interval '1 hour') where user_id=$1",
    [userId, hours]
  )
}

/**
 * Memories inserted straight into SQL have no embedding, so the product's
 * semantic search could never find them. Embed them the way the API does
 * (memories.service.ts: `${title}\n${content}`, 1024 dimensions).
 */
async function embedSeededMemories(userId: string) {
  const rows = await sql(
    "select id, summary, content from memories where user_id = $1 and embedding is null and deleted_at is null",
    [userId]
  )
  for (const row of rows) {
    const response = await fetch(`${chatEnv.OPENAI_BASE_URL}/embeddings`, {
      method: "POST",
      headers: { authorization: `Bearer ${chatEnv.OPENAI_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: chatEnv.OPENAI_EMBEDDING_MODEL || "text-embedding-3-large",
        input: `${row.summary ?? ""}\n${row.content}`,
        dimensions: 1024
      })
    })
    if (!response.ok) throw new Error(`Cannot embed seeded memory: ${response.status}`)
    const { data } = (await response.json()) as { data: { embedding: number[] }[] }
    await sql("update memories set embedding = $2::vector where id = $1", [row.id, `[${data[0]!.embedding.join(",")}]`])
  }
}
