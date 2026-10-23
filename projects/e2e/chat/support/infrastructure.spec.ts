import { test, expect } from "@playwright/test"
import { spawn, type ChildProcess } from "node:child_process"
import { once } from "node:events"
import { createServer } from "node:net"
import { E2E_ROOT } from "../../support/env.ts"

let fake: ChildProcess
let origin: string
let stderr: string
const api = (method: string) => `${origin}/telegram/bote2e-telegram-token/${method}`
const post = async (url: string, body: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  })
const get = async (url: string) => (await fetch(url)).json()
const outbox = (channel: string, chatId: string) =>
  `${origin}/_e2e/${channel}/outbox?chatId=${encodeURIComponent(chatId)}`

// A fresh fake per test isolates global Telegram offsets and pending polls.
test.beforeEach(async () => {
  const socket = createServer()
  socket.listen(0, "127.0.0.1")
  await once(socket, "listening")
  const address = socket.address() as { port: number }
  await new Promise<void>((resolve, reject) =>
    socket.close((error) => (error ? reject(error) : resolve()))
  )
  origin = `http://127.0.0.1:${address.port}`
  fake = spawn(process.execPath, ["support/fake-services.mjs"], {
    cwd: E2E_ROOT,
    env: { ...process.env, E2E_MAIL_PORT: String(address.port) },
    stdio: ["ignore", "pipe", "pipe"]
  })
  stderr = ""
  fake.stderr!.on("data", (chunk) => {
    stderr += String(chunk)
  })
  await expect
    .poll(async () =>
      fetch(`${origin}/health`)
        .then((r) => r.status)
        .catch(() => 0)
    )
    .toBe(200)
})
test.afterEach(async () => {
  if (fake?.exitCode === null) {
    const exited = once(fake, "exit")
    fake.kill("SIGTERM")
    await exited
  }
})

test("WAHA session identity and health", async () => {
  expect(await get(`${origin}/api/sessions/default`)).toMatchObject({ status: "WORKING" })
  expect(await get(`${origin}/api/sessions/default/me`)).toEqual({ id: "6281100000000@c.us" })
  await post(`${origin}/waha/_e2e/status`, { status: "FAILED" })
  expect(await get(`${origin}/waha/api/sessions/default`)).toMatchObject({ status: "FAILED" })
})

test("WAHA captures text and files in order, scoped to chat", async () => {
  const first = await (await post(`${origin}/api/sendText`, { chatId: "one", text: "*hi*" })).json()
  await post(`${origin}/api/sendFile`, {
    chatId: "one",
    caption: "invoice",
    file: {
      filename: "invoice.pdf",
      mimetype: "application/pdf",
      data: Buffer.from("pdf").toString("base64")
    }
  })
  await post(`${origin}/api/sendText`, { chatId: "two", text: "private" })
  const rows = await get(outbox("wa", "one"))
  expect(first.id).toMatch(/^true_one_/)
  expect(rows).toHaveLength(2)
  expect(rows[0].text).toBe("*hi*")
  expect(rows[1].file).toEqual({ filename: "invoice.pdf", mimetype: "application/pdf", size: 3 })
  expect(rows[1].sequence).toBeGreaterThan(rows[0].sequence)
  await fetch(outbox("wa", "one"), { method: "DELETE" })
  expect(await get(outbox("wa", "one"))).toEqual([])
  expect(await get(outbox("wa", "two"))).toHaveLength(1)
})

test("WAHA typing/read endpoints never create chat messages", async () => {
  for (const path of ["startTyping", "stopTyping", "sendSeen"])
    expect((await post(`${origin}/api/${path}`, { chatId: "one" })).status).toBe(200)
  expect(await get(outbox("wa", "one"))).toEqual([])
})

test("unknown WAHA and Telegram methods are observable 404s", async () => {
  expect((await post(`${origin}/api/unknown`, {})).status).toBe(404)
  await expect.poll(() => stderr).toContain("[fake waha] unhandled")
  expect((await post(api("unknownMethod"), {})).status).toBe(404)
})

test("Telegram identity and supported auxiliary methods", async () => {
  expect(await (await post(api("getMe"), {})).json()).toMatchObject({
    ok: true,
    result: { id: 900000001, is_bot: true }
  })
  for (const method of [
    "sendChatAction",
    "answerCallbackQuery",
    "setMyCommands",
    "leaveChat",
    "deleteWebhook"
  ])
    expect(await (await post(api(method), {})).json()).toEqual({ ok: true, result: true })
  expect(await (await post(api("getChatAdministrators"), {})).json()).toEqual({
    ok: true,
    result: []
  })
  expect(await (await post(api("getChat"), { chat_id: 1 })).json()).toMatchObject({
    ok: true,
    result: { id: 1 }
  })
})

test("Telegram holds empty polls and wakes when an update arrives", async () => {
  let returned = false
  const pending = post(api("getUpdates"), { offset: 0, timeout: 5 }).then(async (r) => {
    returned = true
    return r.json()
  })
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(returned).toBe(false)
  const update = await (
    await post(`${origin}/_e2e/tg/updates`, { message: { message_id: 1, text: "hello" } })
  ).json()
  expect(update.update_id).toBe(1)
  expect(await pending).toMatchObject({ ok: true, result: [update] })
  // Redelivery until acknowledged; next offset acknowledges the prior batch.
  expect(await (await post(api("getUpdates"), { offset: 1, timeout: 0 })).json()).toMatchObject({
    result: [update]
  })
  expect(await (await post(api("getUpdates"), { offset: 2, timeout: 0 })).json()).toEqual({
    ok: true,
    result: []
  })
})

test("Telegram poll timeout returns an empty result", async () => {
  const start = Date.now()
  expect(await (await post(api("getUpdates"), { timeout: 0.1 })).json()).toEqual({
    ok: true,
    result: []
  })
  expect(Date.now() - start).toBeGreaterThanOrEqual(90)
})

test("Telegram accepts callbacks and rejects malformed updates", async () => {
  expect((await post(`${origin}/_e2e/tg/updates`, {})).status).toBe(400)
  const callback = { callback_query: { id: "cb", data: "done:item" } }
  await post(`${origin}/_e2e/tg/updates`, callback)
  expect(await (await post(api("getUpdates"), {})).json()).toMatchObject({
    result: [{ ...callback, update_id: 1 }]
  })
})

test("Telegram captures HTML, keyboards and multipart documents", async () => {
  const body = {
    chat_id: "123",
    text: "<b>Saved</b>",
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: [[{ text: "Done", callback_data: "done:1" }]] }
  }
  expect(await (await post(api("sendMessage"), body)).json()).toMatchObject({
    ok: true,
    result: { message_id: 1, text: body.text, chat: { id: 123 } }
  })
  const form = new FormData()
  form.set("chat_id", "123")
  form.set("document", new Blob(["invoice"]), "invoice.pdf")
  expect((await fetch(api("sendDocument"), { method: "POST", body: form })).status).toBe(200)
  const rows = await get(outbox("tg", "123"))
  expect(rows[0]).toMatchObject(body)
  expect(rows[1].file).toMatchObject({ filename: "invoice.pdf", size: 7 })
  await post(api("sendMessage"), { chat_id: "456", text: "other" })
  await fetch(outbox("tg", "123"), { method: "DELETE" })
  expect(await get(outbox("tg", "123"))).toHaveLength(0)
  expect(await get(outbox("tg", "456"))).toHaveLength(1)
})

test("both media download routes serve fixtures and refuse traversal", async () => {
  expect(await (await post(api("getFile"), { file_id: "invoice.pdf" })).json()).toMatchObject({
    result: { file_path: "invoice.pdf" }
  })
  for (const prefix of ["/api/files/", "/telegram/file/bote2e-telegram-token/"]) {
    const response = await fetch(`${origin}${prefix}invoice.pdf`)
    expect(response.headers.get("content-type")).toBe("application/pdf")
    expect((await response.text()).startsWith("%PDF")).toBe(true)
    expect((await fetch(`${origin}${prefix}missing.pdf`)).status).toBe(404)
    expect((await fetch(`${origin}${prefix}..%2Fpackage.json`)).status).toBe(400)
  }
})

test("outboxes require chat scope", async () => {
  for (const channel of ["wa", "tg"])
    expect((await fetch(`${origin}/_e2e/${channel}/outbox`)).status).toBe(400)
})
