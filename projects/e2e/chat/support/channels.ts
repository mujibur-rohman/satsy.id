import { createHmac, randomUUID } from "node:crypto"
import { stat } from "node:fs/promises"
import { resolve } from "node:path"
import { setTimeout as pause } from "node:timers/promises"
import { E2E_ROOT, URLS } from "../../support/env.ts"
import { sql } from "../../support/db.ts"
import { CHAT_PORTS, chatEnv } from "./env.ts"
import type { ChatContext } from "./chat-user.ts"

export interface CapturedMessage {
  id: string
  sequence: number
  at: number
  text?: string
  caption?: string
  parse_mode?: string
  reply_markup?: {
    inline_keyboard?: { text: string; callback_data?: string; url?: string }[][]
  }
  file?: { filename: string; mimetype: string; size: number }
}
export interface Reply {
  texts: string[]
  files: NonNullable<CapturedMessage["file"]>[]
  buttons: { text: string; callback_data?: string; url?: string }[]
  raw: CapturedMessage[]
}
export interface SendTurn {
  user?: string
  attachment?: { file: string; caption?: string | null }
  replyTo?: string
  forwarded?: boolean
  waTypeOverride?: "sticker" | "location" | "vcard" | "reaction" | "empty"
}
/** The fake Telegram bot's username (support/fake-services.mjs). */
export const TELEGRAM_BOT_USERNAME = "satsy_e2e_bot"

/**
 * In a group the bot only answers messages addressed to it, so every group
 * turn is called the way a member would: /satsy on WhatsApp, a mention on
 * Telegram. The API strips the call before the agent sees the text.
 * Stickers, locations and other non-text turns stay unaddressed.
 */
export function addressed(ctx: ChatContext, turn: SendTurn, text: string): string {
  if (!ctx.group || turn.waTypeOverride) return text
  const call = ctx.channel === "whatsapp" ? "/satsy" : `@${TELEGRAM_BOT_USERNAME}`
  return text ? `${call} ${text}` : call
}
const mentionEntities = (ctx: ChatContext, text: string) =>
  ctx.group && text.startsWith(`@${TELEGRAM_BOT_USERNAME}`)
    ? [{ type: "mention", offset: 0, length: TELEGRAM_BOT_USERNAME.length + 1 }]
    : undefined

const mimeOf = (name: string) =>
  ({
    jpg: "image/jpeg",
    png: "image/png",
    pdf: "application/pdf",
    ogg: "audio/ogg"
  })[name.split(".").at(-1)!] ?? "application/octet-stream"

async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(10_000)
  })
  if (!response.ok)
    throw new Error(
      `${init?.method ?? "GET"} ${url}: ${response.status} ${await response.text()}`
    )
  return response
}
const outboxUrl = (ctx: ChatContext) =>
  `${URLS.mail}/_e2e/${ctx.channel === "whatsapp" ? "wa" : "tg"}/outbox?chatId=${encodeURIComponent(ctx.chatId)}`
export const outbox = async (ctx: ChatContext): Promise<CapturedMessage[]> =>
  (await request(outboxUrl(ctx))).json()
export const clearOutbox = async (ctx: ChatContext) => {
  await request(outboxUrl(ctx), { method: "DELETE" })
}
export const cursor = async (ctx: ChatContext) =>
  (await outbox(ctx)).at(-1)?.sequence ?? 0

/** Native non-text payloads must carry their actual media/metadata, not a blank text message. */
export function whatsAppEvent(
  ctx: ChatContext,
  turn: SendTurn,
  id: string,
  timestamp: number
) {
  const file = turn.attachment?.file
  const type = turn.waTypeOverride
  const special = type
    ? {
        sticker: {
          hasMedia: true,
          type: "sticker",
          media: {
            url: "/api/files/sticker.webp",
            mimetype: "image/webp",
            filename: "sticker.webp"
          }
        },
        location: {
          type: "location",
          location: {
            latitude: -6.2,
            longitude: 106.8,
            description: "Lokasi sintetis QA"
          }
        },
        vcard: {
          type: "vcard",
          vCards: [
            "BEGIN:VCARD\nVERSION:3.0\nFN:Kontak QA\nTEL:+6281100000000\nEND:VCARD"
          ]
        },
        reaction: {
          type: "reaction",
          reaction: { text: "👍", messageId: turn.replyTo ?? "" }
        },
        empty: { type: "chat" }
      }[type]
    : {}
  return {
    event: type === "reaction" ? "message.reaction" : "message",
    session: "default",
    me: { id: "6281100000000@c.us" },
    payload: {
      id,
      from: ctx.chatId,
      ...(ctx.group ? { participant: ctx.group.senderId } : {}),
      fromMe: false,
      body: addressed(ctx, turn, turn.user ?? turn.attachment?.caption ?? ""),
      timestamp,
      hasMedia: !!file,
      ...(file
        ? {
            media: {
              url: `/api/files/${encodeURIComponent(file)}`,
              mimetype: mimeOf(file),
              filename: file
            }
          }
        : {}),
      ...(turn.forwarded ? { isForwarded: true } : {}),
      ...(turn.replyTo ? { replyTo: { id: turn.replyTo } } : {}),
      ...special
    }
  }
}

export async function send(ctx: ChatContext, turn: SendTurn): Promise<string> {
  const file = turn.attachment?.file
  if (file && (file.includes("/") || file.includes("\\") || file === ".."))
    throw new Error("Attachment must name a fixture")
  const mime = file ? mimeOf(file) : undefined
  const text = addressed(ctx, turn, turn.user ?? turn.attachment?.caption ?? "")
  const timestamp = Math.floor(Date.now() / 1000)
  let id: string
  if (ctx.channel === "whatsapp") {
    id = `false_${ctx.chatId}_${randomUUID()}`
    const body = JSON.stringify(whatsAppEvent(ctx, turn, id, timestamp))
    const response = await request(
      `http://localhost:${CHAT_PORTS.gateway}/webhooks/waha`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-webhook-hmac": createHmac("sha512", chatEnv.WAHA_HOOK_HMAC_KEY)
            .update(body)
            .digest("hex"),
          "x-webhook-hmac-algorithm": "sha512"
        },
        body
      }
    )
    if (response.status !== 202)
      throw new Error(`WAHA webhook expected 202, got ${response.status}`)
  } else {
    const numericId =
      Number(
        BigInt(`0x${randomUUID().replaceAll("-", "").slice(0, 8)}`) %
          2_000_000_000n
      ) + 1
    id = String(numericId)
    const media = file
      ? {
          file_id: file,
          file_unique_id: file,
          file_name: file,
          mime_type: mime,
          file_size: (await stat(resolve(E2E_ROOT, "chat/fixtures", file))).size
        }
      : undefined
    const special = turn.waTypeOverride
      ? {
          sticker: {
            sticker: {
              file_id: "sticker.webp",
              file_unique_id: "sticker.webp",
              type: "regular",
              width: 128,
              height: 128,
              is_animated: false,
              is_video: false
            }
          },
          location: { location: { latitude: -6.2, longitude: 106.8 } },
          vcard: {
            contact: { phone_number: "6281100000000", first_name: "E2E" }
          },
          reaction: {},
          empty: {}
        }[turn.waTypeOverride]
      : {}
    await request(`${URLS.mail}/_e2e/tg/updates`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: {
          message_id: numericId,
          from: {
            id: Number(ctx.group?.senderId ?? ctx.chatId),
            is_bot: false,
            first_name: ctx.group?.owner.displayName ?? ctx.user.displayName
          },
          chat: ctx.group
            ? { id: Number(ctx.chatId), type: "supergroup", title: ctx.user.displayName }
            : { id: Number(ctx.chatId), type: "private" },
          date: timestamp,
          ...(turn.forwarded
            ? {
                forward_origin: {
                  type: "hidden_user",
                  sender_user_name: "E2E group",
                  date: timestamp - 60
                }
              }
            : {}),
          ...(file
            ? {
                caption: text,
                ...(mentionEntities(ctx, text)
                  ? { caption_entities: mentionEntities(ctx, text) }
                  : {}),
                ...(mime?.startsWith("image/")
                  ? { photo: [media] }
                  : mime?.startsWith("audio/")
                    ? { voice: media }
                    : { document: media })
              }
            : text
              ? {
                  text,
                  ...(mentionEntities(ctx, text)
                    ? { entities: mentionEntities(ctx, text) }
                    : {})
                }
              : {}),
          ...(turn.replyTo
            ? {
                reply_to_message: {
                  message_id: Number(turn.replyTo),
                  from: { id: 900000001, is_bot: true, first_name: "Satsy E2E" }
                }
              }
            : {}),
          ...special
        }
      })
    })
  }
  ctx.inboundIds.push(id)
  return id
}

export function asReply(raw: CapturedMessage[]): Reply {
  return {
    texts: raw.map((m) => m.text ?? m.caption ?? "").filter(Boolean),
    files: raw.flatMap((m) => (m.file ? [m.file] : [])),
    buttons: raw.flatMap((m) => m.reply_markup?.inline_keyboard?.flat() ?? []),
    raw
  }
}

async function inboundTurnsCompleted(ctx: ChatContext): Promise<boolean> {
  const turns = await sql(
    "select completed_at from agent_turns where user_id=$1 and channel_message_id=any($2::text[])",
    [ctx.user.id, ctx.inboundIds]
  )
  return turns.every((turn) => turn.completed_at)
}

export async function waitForReply(
  ctx: ChatContext,
  {
    after,
    timeoutMs = 90_000,
    quietMs = 3_000,
    isProcessed = () => inboundTurnsCompleted(ctx)
  }: {
    after: number
    timeoutMs?: number
    quietMs?: number
    isProcessed?: () => Promise<boolean>
  }
): Promise<Reply> {
  const deadline = Date.now() + timeoutMs
  let latest = 0
  let changedAt = Date.now()
  while (Date.now() < deadline) {
    const messages = (await outbox(ctx)).filter((m) => m.sequence > after)
    const last = messages.at(-1)?.sequence ?? 0
    if (last !== latest) {
      latest = last
      changedAt = Date.now()
    }
    // WAHA pacing may exceed the quiet window between a file and its text.
    // The persisted delivery completion is the authoritative final boundary.
    if (
      messages.length &&
      Date.now() - changedAt >= quietMs &&
      (await isProcessed())
    )
      return asReply(messages)
    await pause(300)
  }
  throw new Error(
    `No complete ${ctx.channel} reply for ${ctx.chatId} after cursor ${after} within ${timeoutMs}ms`
  )
}

export async function expectNoReply(
  ctx: ChatContext,
  { waitMs = 10_000, after = 0 }: { waitMs?: number; after?: number } = {}
): Promise<void> {
  const deadline = Date.now() + waitMs
  const processingDeadline = Date.now() + 90_000
  while (Date.now() < processingDeadline) {
    if ((await outbox(ctx)).some((m) => m.sequence > after))
      throw new Error("Expected silence, but the channel sent a reply")
    const turns = await sql(
      "select completed_at from agent_turns where user_id=$1 and channel_message_id = any($2::text[])",
      [ctx.user.id, ctx.inboundIds]
    )
    // Ignored media never creates a turn. Text must finish processing before
    // silence counts as success; a slow model must not become a false pass.
    if (Date.now() >= deadline && turns.every((turn) => turn.completed_at))
      return
    await pause(300)
  }
  throw new Error(
    "Inbound processing did not finish while checking expected silence"
  )
}
