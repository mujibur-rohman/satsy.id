/**
 * Stand-ins for the two outside services the web flows touch. The API under
 * test is pointed here (RESEND_API_URL, TRIPAY_API_URL), so a test run sends
 * no real email and creates no real payment.
 *
 * Resend
 *   POST   /emails                 Resend's request shape; answers { id }
 *   GET    /emails?to=x            everything received, newest first
 *   DELETE /emails                 forget everything
 *   GET    /                       an inbox page, for looking at mail by eye
 *
 * Tripay (the paths the API calls, under /tripay)
 *   GET    /tripay/merchant/payment-channel
 *   POST   /tripay/transaction/create
 *   GET    /tripay/transaction/detail?reference=
 *   GET    /tripay/merchant/transactions?merchant_ref=
 * plus the test controls
 *   POST   /tripay/_e2e/settle     { merchantRef?, reference?, status } — sets
 *                                  the status and fires the signed callback
 *   GET    /tripay/_e2e/transactions
 *
 * WAHA (under /waha, the WhatsApp gateway)
 *   GET    /waha/api/sessions/:name   { status } — WORKING unless changed
 *   POST   /waha/_e2e/status          { status } — e.g. FAILED, SCAN_QR_CODE
 *   Sending and media endpoints capture chat traffic for the opt-in chat suite.
 *
 * OpenAI (under /openai/v1, via OPENAI_BASE_URL)
 *   POST   /openai/v1/embeddings  deterministic vectors: words and character
 *          trigrams hashed into the requested dimensions, so texts that share
 *          words land close together. Anything else answers 503, so a test
 *          never reaches the real API by accident.
 *
 * S3 (path style, under /s3/<bucket>/<key>)
 *   The calls S3ObjectStorage makes: put/get/head/delete/copy, presigned
 *   PUT/GET from the browser, and multipart upload. Signatures are not
 *   checked. Objects live in memory and vanish when this process stops.
 *   POST /s3/_e2e/fail-deletes { prefix, on } makes DELETEs under a key prefix answer 503.
 *
 * Each email is also written to reports/mail/ so a run leaves something a
 * person can open.
 */
import { createHash, createHmac, randomUUID } from "node:crypto"
import { createServer } from "node:http"
import { mkdirSync, writeFileSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { basename, dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const port = Number(process.env.E2E_MAIL_PORT ?? 3999)
const privateKey = process.env.TRIPAY_PRIVATE_KEY ?? ""
const callbackUrl = process.env.E2E_TRIPAY_CALLBACK_URL ?? ""
const outDir = resolve(dirname(fileURLToPath(import.meta.url)), "../reports/mail")
mkdirSync(outDir, { recursive: true })

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" })
  res.end(JSON.stringify(body))
}
const ok = (res, data) => json(res, 200, { success: true, message: "", data })
const nope = (res, status, message) => json(res, status, { success: false, message, data: null })

const readBody = (req) =>
  new Promise((done, fail) => {
    let data = ""
    req.on("data", (chunk) => (data += chunk))
    req.on("end", () => done(data))
    req.on("error", fail)
  })

const escape = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])

// ---------------------------------------------------------------- Resend ---

/** @type {any[]} */
let inbox = []
let mailCounter = 0

async function resend(req, res, url) {
  if (req.method === "POST" && url.pathname === "/emails") {
    const body = JSON.parse((await readBody(req)) || "{}")
    const idempotencyKey = req.headers["idempotency-key"]
    const duplicate = inbox.find((m) => idempotencyKey && m.idempotencyKey === idempotencyKey)
    if (duplicate) return json(res, 200, { id: duplicate.id })

    const id = `e2e_${Date.now()}_${++mailCounter}`
    const to = [body.to].flat().map(String)
    const kind = (body.tags ?? []).find((t) => t.name === "kind")?.value ?? null
    const message = { id, idempotencyKey, receivedAt: new Date().toISOString(), ...body, to, kind }
    inbox.unshift(message)
    const file = `${message.receivedAt.replace(/[:.]/g, "-")}_${kind ?? "mail"}_${to[0]}`.replace(/[^\w@.-]/g, "_")
    writeFileSync(resolve(outDir, `${file}.html`), String(body.html ?? ""))
    writeFileSync(resolve(outDir, `${file}.json`), JSON.stringify(message, null, 2))
    return json(res, 200, { id })
  }
  if (req.method === "GET" && url.pathname === "/emails") {
    const to = url.searchParams.get("to")
    return json(res, 200, to ? inbox.filter((m) => m.to.includes(to)) : inbox)
  }
  if (req.method === "DELETE" && url.pathname === "/emails") {
    inbox = []
    return json(res, 200, { ok: true })
  }
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" })
    res.end(
      `<meta charset="utf-8"><h1>E2E inbox (${inbox.length})</h1>` +
        inbox
          .map(
            (m) =>
              `<details><summary>${escape(m.receivedAt)} · <b>${escape(m.kind)}</b> · ${escape(m.to.join(", "))} · ${escape(m.subject)}</summary>${m.html}</details>`
          )
          .join("")
    )
    return true
  }
  return false
}

// ---------------------------------------------------------------- Tripay ---

const CHANNELS = [
  { group: "QRIS", code: "QRIS2", name: "QRIS", minimum_amount: 1000, maximum_amount: 5_000_000 },
  { group: "Virtual Account", code: "BRIVA", name: "BRI Virtual Account", minimum_amount: 10_000, maximum_amount: 50_000_000 },
  { group: "Virtual Account", code: "BNIVA", name: "BNI Virtual Account", minimum_amount: 10_000, maximum_amount: 50_000_000 },
  { group: "E-Wallet", code: "OVO", name: "OVO", minimum_amount: 1000, maximum_amount: 2_000_000 },
  { group: "Convenience Store", code: "ALFAMART", name: "Alfamart", minimum_amount: 5000, maximum_amount: 2_500_000 },
].map((c) => ({ ...c, active: true, icon_url: null }))

/** @type {Map<string, any>} reference -> transaction */
const transactions = new Map()
let txCounter = 0

function createTransaction(body) {
  const channel = CHANNELS.find((c) => c.code === body.method) ?? CHANNELS[0]
  const reference = `DEV-E2E${Date.now()}${++txCounter}`
  const isQris = channel.code.startsWith("QRIS")
  const isEwallet = channel.group === "E-Wallet"
  const tx = {
    reference,
    merchant_ref: body.merchant_ref,
    amount: Number(body.amount),
    fee_customer: 0,
    status: "UNPAID",
    payment_method: channel.code,
    payment_method_code: channel.code,
    payment_name: channel.name,
    pay_code: isQris || isEwallet ? null : `8888${String(Date.now()).slice(-8)}`,
    checkout_url: isEwallet ? `https://tripay.invalid/checkout/${reference}` : null,
    qr_url: isQris ? `https://tripay.invalid/qr/${reference}.png` : null,
    return_url: body.return_url,
    callback_url: body.callback_url ?? callbackUrl,
    expired_time: body.expired_time,
    instructions: [{ title: `Bayar lewat ${channel.name}`, steps: ["Buka aplikasi", `Masukkan kode <b>${reference}</b>`, "Selesai"] }],
  }
  transactions.set(reference, tx)
  return tx
}

async function settle(body) {
  const tx = body.reference
    ? transactions.get(body.reference)
    : [...transactions.values()].reverse().find((t) => t.merchant_ref === body.merchantRef)
  if (!tx) return { status: 404, body: { message: "no such transaction" } }
  tx.status = body.status ?? "PAID"
  if (body.callback === false) return { status: 200, body: { transaction: tx } }

  const payload = JSON.stringify({
    reference: tx.reference,
    merchant_ref: tx.merchant_ref,
    payment_method: tx.payment_name,
    payment_method_code: tx.payment_method_code,
    total_amount: tx.amount + tx.fee_customer,
    fee_merchant: 0,
    fee_customer: tx.fee_customer,
    total_fee: tx.fee_customer,
    amount_received: tx.amount,
    is_closed_payment: 1,
    status: tx.status,
    paid_at: tx.status === "PAID" ? Math.floor(Date.now() / 1000) : null,
    note: null,
  })
  const signature = createHmac("sha256", privateKey).update(payload).digest("hex")
  const response = await fetch(tx.callback_url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-callback-signature": signature,
      "x-callback-event": "payment_status",
    },
    body: payload,
  })
  return { status: 200, body: { transaction: tx, callbackStatus: response.status, callback: await response.text() } }
}

async function tripay(req, res, url) {
  const path = url.pathname.replace(/^\/tripay/, "")
  if (req.method === "GET" && path === "/merchant/payment-channel") return ok(res, CHANNELS)
  if (req.method === "POST" && path === "/transaction/create") {
    return ok(res, createTransaction(JSON.parse((await readBody(req)) || "{}")))
  }
  if (req.method === "GET" && path === "/transaction/detail") {
    const tx = transactions.get(url.searchParams.get("reference") ?? "")
    return tx ? ok(res, tx) : nope(res, 404, "Transaksi tidak ditemukan")
  }
  if (req.method === "GET" && path === "/merchant/transactions") {
    const ref = url.searchParams.get("merchant_ref")
    const found = [...transactions.values()].filter((t) => t.merchant_ref === ref)
    return found.length ? ok(res, found) : nope(res, 404, "Transaksi tidak ditemukan")
  }
  if (req.method === "POST" && path === "/_e2e/settle") {
    const result = await settle(JSON.parse((await readBody(req)) || "{}"))
    return json(res, result.status, result.body)
  }
  if (req.method === "GET" && path === "/_e2e/transactions") return json(res, 200, [...transactions.values()])
  return nope(res, 404, `fake tripay: ${req.method} ${path}`)
}

// -------------------------------------------------------------------- S3 ---

/** @type {Map<string, { body: Buffer, type: string, etag: string }>} */
const objects = new Map()
/** @type {Map<string, { key: string, type: string, parts: Map<number, { body: Buffer, etag: string }> }>} */
const uploads = new Map()
let uploadCounter = 0
/** Test control: deletes of keys under these prefixes fail, to see how a half-done delete behaves. */
const failingPrefixes = new Set()

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, PUT, POST, DELETE, HEAD",
  "access-control-allow-headers": "*",
  "access-control-expose-headers": "ETag, Content-Length, Content-Type",
}

const readRaw = (req) =>
  new Promise((done, fail) => {
    const chunks = []
    req.on("data", (chunk) => chunks.push(chunk))
    req.on("end", () => done(Buffer.concat(chunks)))
    req.on("error", fail)
  })

/** The SDK may stream with `aws-chunked` framing; strip it back to the bytes. */
function unchunk(req, raw) {
  const streaming = String(req.headers["x-amz-content-sha256"] ?? "").startsWith("STREAMING")
  const encoded = String(req.headers["content-encoding"] ?? "").includes("aws-chunked")
  if (!streaming && !encoded) return raw
  const out = []
  let at = 0
  while (at < raw.length) {
    const lineEnd = raw.indexOf("\r\n", at)
    if (lineEnd < 0) break
    const size = parseInt(raw.subarray(at, lineEnd).toString().split(";")[0], 16)
    if (!size) break
    out.push(raw.subarray(lineEnd + 2, lineEnd + 2 + size))
    at = lineEnd + 2 + size + 2
  }
  return Buffer.concat(out)
}

const etagOf = (body) => `"${createHash("md5").update(body).digest("hex")}"`

function xml(res, status, body) {
  res.writeHead(status, { ...CORS, "content-type": "application/xml" })
  res.end(`<?xml version="1.0" encoding="UTF-8"?>${body}`)
}
const noKey = (res, key) => xml(res, 404, `<Error><Code>NoSuchKey</Code><Message>${escape(key)}</Message></Error>`)

async function s3(req, res, url) {
  if (url.pathname === "/s3/_e2e/fail-deletes") {
    const { prefix, on } = JSON.parse((await readBody(req)) || "{}")
    if (on) failingPrefixes.add(prefix)
    else failingPrefixes.delete(prefix)
    return json(res, 200, { failing: [...failingPrefixes] })
  }
  const [, bucket, ...rest] = url.pathname.replace(/^\/s3/, "").split("/")
  const key = decodeURIComponent(rest.join("/"))
  const id = `${bucket}/${key}`
  const q = url.searchParams

  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS)
    return res.end()
  }

  if (req.method === "POST" && q.has("uploads")) {
    const uploadId = `up${Date.now()}${++uploadCounter}`
    uploads.set(uploadId, { key: id, type: String(req.headers["content-type"] ?? "application/octet-stream"), parts: new Map() })
    return xml(res, 200, `<InitiateMultipartUploadResult><Bucket>${bucket}</Bucket><Key>${escape(key)}</Key><UploadId>${uploadId}</UploadId></InitiateMultipartUploadResult>`)
  }
  if (q.has("uploadId")) {
    const upload = uploads.get(q.get("uploadId") ?? "")
    if (!upload) return xml(res, 404, "<Error><Code>NoSuchUpload</Code></Error>")
    if (req.method === "PUT") {
      const body = unchunk(req, await readRaw(req))
      const etag = etagOf(body)
      upload.parts.set(Number(q.get("partNumber")), { body, etag })
      res.writeHead(200, { ...CORS, etag })
      return res.end()
    }
    if (req.method === "GET") {
      const parts = [...upload.parts.entries()].sort((a, b) => a[0] - b[0])
      return xml(res, 200, `<ListPartsResult><IsTruncated>false</IsTruncated>${parts.map(([n, p]) => `<Part><PartNumber>${n}</PartNumber><ETag>${escape(p.etag)}</ETag><Size>${p.body.length}</Size></Part>`).join("")}</ListPartsResult>`)
    }
    if (req.method === "POST") {
      await readRaw(req)
      const body = Buffer.concat([...upload.parts.entries()].sort((a, b) => a[0] - b[0]).map(([, p]) => p.body))
      const etag = etagOf(body)
      objects.set(upload.key, { body, type: upload.type, etag })
      uploads.delete(q.get("uploadId") ?? "")
      return xml(res, 200, `<CompleteMultipartUploadResult><Bucket>${bucket}</Bucket><Key>${escape(key)}</Key><ETag>${escape(etag)}</ETag></CompleteMultipartUploadResult>`)
    }
    if (req.method === "DELETE") {
      uploads.delete(q.get("uploadId") ?? "")
      res.writeHead(204, CORS)
      return res.end()
    }
  }

  if (req.method === "PUT") {
    const source = req.headers["x-amz-copy-source"]
    if (source) {
      const from = objects.get(decodeURIComponent(String(source)).replace(/^\//, ""))
      await readRaw(req)
      if (!from) return noKey(res, String(source))
      objects.set(id, { ...from })
      return xml(res, 200, `<CopyObjectResult><ETag>${escape(from.etag)}</ETag><LastModified>${new Date().toISOString()}</LastModified></CopyObjectResult>`)
    }
    const body = unchunk(req, await readRaw(req))
    const etag = etagOf(body)
    objects.set(id, { body, type: String(req.headers["content-type"] ?? "application/octet-stream"), etag })
    res.writeHead(200, { ...CORS, etag })
    return res.end()
  }
  if (req.method === "GET" || req.method === "HEAD") {
    const object = objects.get(id)
    if (!object) {
      if (req.method === "HEAD") {
        res.writeHead(404, CORS)
        return res.end()
      }
      return noKey(res, key)
    }
    const headers = {
      ...CORS,
      "content-type": q.get("response-content-type") ?? object.type,
      "content-length": String(object.body.length),
      etag: object.etag,
      "last-modified": new Date().toUTCString(),
    }
    const disposition = q.get("response-content-disposition")
    if (disposition) headers["content-disposition"] = disposition
    res.writeHead(200, headers)
    return res.end(req.method === "HEAD" ? undefined : object.body)
  }
  if (req.method === "DELETE") {
    if ([...failingPrefixes].some((p) => key.startsWith(p))) return xml(res, 503, "<Error><Code>SlowDown</Code><Message>e2e: deletes are failing</Message></Error>")
    objects.delete(id)
    res.writeHead(204, CORS)
    return res.end()
  }
  return xml(res, 405, "<Error><Code>MethodNotAllowed</Code></Error>")
}

// ------------------------------------------------------------------ WAHA ---

let wahaStatus = "WORKING"
const waOutbox = []
const tgOutbox = []
const waActions = []
const tgUpdates = []
const tgPolls = new Set()
let updateId = 0
let messageId = 0
let sequence = 0
const fixtureDir = resolve(dirname(fileURLToPath(import.meta.url)), "../chat/fixtures")
const bot = { id: 900000001, is_bot: true, first_name: "Satsy E2E", username: "satsy_e2e_bot" }

async function fixture(res, name) {
  // Never allow a media reference to escape the fixture directory.
  if (!name || basename(name) !== name || name === "." || name === "..") {
    return json(res, 400, { message: "invalid fixture name" })
  }
  try {
    const body = await readFile(resolve(fixtureDir, name))
    const type = { jpg: "image/jpeg", png: "image/png", pdf: "application/pdf", ogg: "audio/ogg", webp: "image/webp" }[name.split(".").at(-1)] ?? "application/octet-stream"
    res.writeHead(200, { "content-type": type, "content-length": body.length })
    res.end(body)
  } catch (error) {
    if (error.code !== "ENOENT") throw error
    json(res, 404, { message: `fixture not found: ${name}` })
  }
}

function capture(outbox, body) {
  const message = { ...body, at: Date.now(), sequence: ++sequence }
  outbox.push(message)
  return message
}

function outboxControl(req, res, url, outbox) {
  const chatId = url.searchParams.get("chatId")
  if (!chatId) return json(res, 400, { message: "chatId is required" })
  const belongs = (m) => String(m.chatId ?? m.chat_id) === chatId
  if (req.method === "GET") return json(res, 200, outbox.filter(belongs))
  if (req.method === "DELETE") {
    for (let i = outbox.length - 1; i >= 0; i--) if (belongs(outbox[i])) outbox.splice(i, 1)
    return json(res, 200, { ok: true })
  }
  json(res, 405, { message: "method not allowed" })
}

async function waha(req, res, url) {
  const path = url.pathname.replace(/^\/waha/, "")
  if (path === "/_e2e/wa/outbox") return outboxControl(req, res, url, waOutbox)
  if (req.method === "POST" && path === "/_e2e/status") {
    wahaStatus = JSON.parse((await readBody(req)) || "{}").status ?? "WORKING"
    return json(res, 200, { status: wahaStatus })
  }
  if (req.method === "GET" && /^\/api\/sessions\/[^/]+\/me$/.test(path)) return json(res, 200, { id: "6281100000000@c.us" })
  if (req.method === "GET" && /^\/api\/sessions\/[^/]+$/.test(path)) {
    return json(res, 200, { name: path.split("/").at(-1), status: wahaStatus, me: { id: "6281100000000@c.us" } })
  }
  if (req.method === "GET" && path.startsWith("/api/files/")) return fixture(res, decodeURIComponent(path.slice(11)))
  if (req.method === "POST" && ["/api/sendText", "/api/sendFile"].includes(path)) {
    const body = JSON.parse(await readBody(req))
    const id = `true_${body.chatId}_${randomUUID()}`
    const file = body.file ? { filename: body.file.filename, mimetype: body.file.mimetype, size: Buffer.from(body.file.data ?? "", "base64").length } : undefined
    capture(waOutbox, { id, chatId: body.chatId, text: body.text, caption: body.caption, ...(file ? { file } : {}) })
    return json(res, 200, { id })
  }
  if (req.method === "POST" && ["/api/startTyping", "/api/stopTyping", "/api/sendSeen"].includes(path)) {
    capture(waActions, { method: path, ...JSON.parse(await readBody(req)) })
    return json(res, 200, { ok: true })
  }
  // Group cases are deferred, but these are every additional WahaApi method.
  if (req.method === "GET" && /\/groups\/[^/]+\/participants\/v2$/.test(path)) return json(res, 200, [])
  if (req.method === "GET" && /\/groups\/[^/]+$/.test(path)) return json(res, 200, { id: decodeURIComponent(path.split("/").at(-1)), subject: "E2E group" })
  if (req.method === "POST" && /\/groups\/[^/]+\/leave$/.test(path)) return json(res, 200, { ok: true })
  if (req.method === "GET" && /\/lids\/pn\/[^/]+$/.test(path)) return json(res, 200, { lid: null, pn: decodeURIComponent(path.split("/").at(-1)) })
  if (req.method === "GET" && /\/lids\/[^/]+$/.test(path)) return json(res, 200, { lid: decodeURIComponent(path.split("/").at(-1)), pn: null })
  console.error(`[fake waha] unhandled ${req.method} ${path}`)
  return json(res, 404, { message: `fake waha: ${req.method} ${path} is not faked` })
}

function releasePoll(poll) {
  if (poll.res.destroyed) return poll.close()
  const updates = tgUpdates.filter((u) => u.update_id >= poll.offset)
  if (!updates.length) return
  poll.close()
  json(poll.res, 200, { ok: true, result: updates })
}

async function telegram(req, res, url) {
  if (url.pathname === "/_e2e/tg/outbox") return outboxControl(req, res, url, tgOutbox)
  if (url.pathname === "/_e2e/tg/updates" && req.method === "POST") {
    const body = JSON.parse(await readBody(req))
    if (!body.message && !body.callback_query) return json(res, 400, { message: "message or callback_query required" })
    const update = { ...body, update_id: ++updateId }
    tgUpdates.push(update)
    for (const poll of tgPolls) releasePoll(poll)
    return json(res, 200, update)
  }
  const file = /^\/telegram\/file\/bot[^/]+\/(.+)$/.exec(url.pathname)
  if (file && req.method === "GET") return fixture(res, decodeURIComponent(file[1]))
  const method = /^\/telegram\/bot[^/]+\/(\w+)$/.exec(url.pathname)?.[1]
  const reply = (result) => json(res, 200, { ok: true, result })
  if (req.method !== "POST" || !method) return json(res, 404, { ok: false, description: "unknown Telegram route" })
  let body
  if (String(req.headers["content-type"]).startsWith("multipart/form-data")) {
    const form = await new Response(await readRaw(req), { headers: { "content-type": req.headers["content-type"] } }).formData()
    const document = form.get("document")
    body = { chat_id: form.get("chat_id"), file: { filename: document.name, size: document.size, mimetype: document.type } }
  } else body = JSON.parse((await readBody(req)) || "{}")
  if (method === "getMe") return reply(bot)
  if (method === "getUpdates") {
    const offset = Number(body.offset ?? 0)
    // Telegram acknowledges updates strictly below the next requested offset.
    while (tgUpdates[0]?.update_id < offset) tgUpdates.shift()
    const pending = tgUpdates.filter((u) => u.update_id >= offset)
    if (pending.length || !Number(body.timeout)) return reply(pending)
    const poll = { res, offset, close: () => { clearTimeout(timer); tgPolls.delete(poll) } }
    const timer = setTimeout(() => { poll.close(); if (!res.destroyed) reply([]) }, Math.min(Number(body.timeout), 60) * 1000)
    tgPolls.add(poll)
    res.once("close", poll.close)
    return
  }
  if (["sendMessage", "sendDocument"].includes(method)) {
    const result = { message_id: ++messageId, chat: { id: Number(body.chat_id), type: "private" }, date: Math.floor(Date.now() / 1000), ...(body.text !== undefined ? { text: body.text } : { document: { file_name: body.file.filename, file_size: body.file.size } }) }
    capture(tgOutbox, { ...body, id: String(result.message_id) })
    return reply(result)
  }
  if (method === "getFile") return reply({ file_id: body.file_id, file_unique_id: body.file_id, file_path: body.file_id })
  if (method === "getChat") return reply({ id: Number(body.chat_id), title: "E2E group" })
  if (method === "getChatAdministrators") return reply([])
  if (["leaveChat", "sendChatAction", "answerCallbackQuery", "setMyCommands", "deleteWebhook"].includes(method)) return reply(true)
  console.error(`[fake telegram] unhandled ${method}`)
  return json(res, 404, { ok: false, description: `unknown method: ${method}` })
}

// ---------------------------------------------------------------- OpenAI ---

function embedText(text, dimensions) {
  const vector = new Float64Array(dimensions)
  const words = String(text).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean)
  const bump = (token, weight) => {
    const h = createHash("sha1").update(token).digest()
    const index = h.readUInt32BE(0) % dimensions
    vector[index] += h[4] & 1 ? weight : -weight
  }
  for (const word of words) {
    bump(`w:${word}`, 1)
    const padded = `  ${word} `
    for (let i = 0; i < padded.length - 2; i++) bump(`t:${padded.slice(i, i + 3)}`, 0.3)
  }
  const norm = Math.hypot(...vector) || 1
  return Array.from(vector, (v) => v / norm)
}

async function openai(req, res, url) {
  const path = url.pathname.replace(/^\/openai/, "")
  if (req.method === "POST" && path === "/v1/embeddings") {
    const body = JSON.parse((await readBody(req)) || "{}")
    const inputs = [body.input].flat()
    const dimensions = Number(body.dimensions ?? 1536)
    return json(res, 200, {
      object: "list",
      model: body.model,
      // The SDK asks for base64 unless told otherwise, and decodes it itself.
      data: inputs.map((input, index) => {
        const vector = embedText(input, dimensions)
        const embedding = body.encoding_format === "base64" ? Buffer.from(new Float32Array(vector).buffer).toString("base64") : vector
        return { object: "embedding", index, embedding }
      }),
      usage: { prompt_tokens: 0, total_tokens: 0 },
    })
  }
  return json(res, 503, { error: { message: `fake openai: ${req.method} ${path} is not faked`, type: "e2e_fake" } })
}

// ---------------------------------------------------------------- server ---

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://localhost:${port}`)
    if (url.pathname === "/health") return json(res, 200, { ok: true })
    if (url.pathname.startsWith("/telegram/") || url.pathname.startsWith("/_e2e/tg/")) return await telegram(req, res, url)
    if (url.pathname.startsWith("/_e2e/wa/")) return await waha(req, res, url)
    if (url.pathname.startsWith("/tripay")) return await tripay(req, res, url)
    if (url.pathname.startsWith("/s3/")) return await s3(req, res, url)
    if (url.pathname.startsWith("/openai/")) return await openai(req, res, url)
    // The WAHA client resolves "/api/..." against the base URL, which drops
    // the /waha prefix, so its calls arrive at the root.
    if (url.pathname.startsWith("/waha/") || url.pathname.startsWith("/api/")) return await waha(req, res, url)
    if ((await resend(req, res, url)) !== false) return
    json(res, 404, { name: "not_found", message: `${req.method} ${url.pathname}` })
  } catch (error) {
    json(res, 500, { name: "fake_error", message: String(error) })
  }
}).listen(port, () => console.log(`fake services on :${port}`))
