import { test, expect } from "@playwright/test"
import {
  addressed,
  whatsAppEvent,
  waitForReply,
  type CapturedMessage
} from "./channels.ts"
import type { ChatContext } from "./chat-user.ts"
const ctx: ChatContext = {
  channel: "whatsapp",
  chatId: "6289900000001@c.us",
  user: { id: "user", email: "qa@satsy.test", displayName: "QA" },
  persona: "ramah",
  locale: "id-ID",
  timezone: "Asia/Jakarta",
  inboundIds: []
}

test("WhatsApp sticker carries media so an adapter that processes it cannot falsely pass silence", () => {
  const event = whatsAppEvent(ctx, { waTypeOverride: "sticker" }, "id", 1)
  expect(event).toMatchObject({
    event: "message",
    payload: {
      type: "sticker",
      hasMedia: true,
      body: "",
      media: { mimetype: "image/webp", url: "/api/files/sticker.webp" }
    }
  })
})
const groupCtx: ChatContext = {
  ...ctx,
  chatId: "120363000000000001@g.us",
  group: {
    owner: { id: "owner", email: "owner@satsy.test", displayName: "QA owner" },
    senderId: "6289900000001@c.us"
  }
}
test("group turns are sent by the owner into the group and call the bot", () => {
  expect(
    whatsAppEvent(groupCtx, { user: "ingetin besok jam 9" }, "id", 1).payload
  ).toMatchObject({
    from: "120363000000000001@g.us",
    participant: "6289900000001@c.us",
    body: "/satsy ingetin besok jam 9"
  })
  expect(addressed(groupCtx, { attachment: { file: "struk.jpg" } }, "")).toBe("/satsy")
  expect(addressed({ ...groupCtx, channel: "telegram" }, {}, "halo")).toBe("@satsy_e2e_bot halo")
  // Stickers stay unaddressed, like a member who just posts one.
  expect(addressed(groupCtx, { waTypeOverride: "sticker" }, "")).toBe("")
  expect(addressed(ctx, {}, "halo")).toBe("halo")
})
test("WhatsApp location and vCard carry native data", () => {
  expect(
    whatsAppEvent(ctx, { waTypeOverride: "location" }, "id", 1).payload
  ).toMatchObject({
    location: { latitude: -6.2, longitude: 106.8 },
    hasMedia: false
  })
  expect(
    whatsAppEvent(ctx, { waTypeOverride: "vcard" }, "id", 1).payload
  ).toMatchObject({ vCards: [expect.stringContaining("BEGIN:VCARD")] })
})
test("reactions use their own webhook event and preserve the target message", () => {
  expect(
    whatsAppEvent(
      ctx,
      { waTypeOverride: "reaction", replyTo: "bot-1" },
      "id",
      1
    )
  ).toMatchObject({
    event: "message.reaction",
    payload: { reaction: { text: "👍", messageId: "bot-1" } }
  })
})
test("regular media, forwards and quotes preserve their metadata", () => {
  expect(
    whatsAppEvent(
      ctx,
      {
        attachment: { file: "invoice.pdf", caption: "simpan" },
        forwarded: true,
        replyTo: "bot-1"
      },
      "id",
      1
    )
  ).toMatchObject({
    event: "message",
    payload: {
      hasMedia: true,
      body: "simpan",
      isForwarded: true,
      replyTo: { id: "bot-1" },
      media: { filename: "invoice.pdf", mimetype: "application/pdf" }
    }
  })
})

test("a quiet gap before inbound completion does not drop a later file reply", async () => {
  const original = globalThis.fetch
  const messages: CapturedMessage[] = [
    {
      id: "file",
      at: 1,
      sequence: 1,
      file: { filename: "KTP.jpg", mimetype: "image/jpeg", size: 10 }
    }
  ]
  let processed = false
  globalThis.fetch = async () =>
    new Response(JSON.stringify(messages), {
      headers: { "content-type": "application/json" }
    })
  const later = setTimeout(() => {
    messages.push({ id: "text", at: 2, sequence: 2, text: "Ini filenya." })
    processed = true
  }, 700)
  try {
    const reply = await waitForReply(ctx, {
      after: 0,
      quietMs: 50,
      timeoutMs: 5000,
      isProcessed: async () => processed
    })
    expect(reply.raw).toHaveLength(2)
    expect(reply.files).toHaveLength(1)
    expect(reply.texts).toEqual(["Ini filenya."])
  } finally {
    clearTimeout(later)
    globalThis.fetch = original
  }
})
