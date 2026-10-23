import { randomInt } from "node:crypto"
import {
  createUser,
  deleteUser,
  sql,
  type TestUser,
  type TestUserOptions
} from "../../support/db.ts"

export type Channel = "whatsapp" | "telegram"
export interface ChatContext {
  user: TestUser
  channel: Channel
  chatId: string
  persona: "ringkas" | "ramah" | "tegas"
  locale: "id-ID" | "en-US"
  timezone: string
  inboundIds: string[]
}

export async function createChatUser(
  options: TestUserOptions & { channel: Channel; persona?: ChatContext["persona"] }
): Promise<ChatContext> {
  const { channel, persona = "ramah", locale = "id-ID", timezone = "Asia/Jakarta" } = options
  const user = await createUser({
    ...options,
    plan: options.plan ?? "pro",
    primaryChannel: channel
  })
  try {
    const chatId =
      channel === "whatsapp"
        ? `62899${String(randomInt(100_000_000)).padStart(8, "0")}@c.us`
        : String(randomInt(700_000_000, 2_000_000_000))
    await sql(
      "insert into user_preferences (user_id, persona) values ($1,$2) on conflict (user_id) do update set persona = excluded.persona",
      [user.id, persona]
    )
    await sql(
      "insert into channel_links (user_id, channel, channel_user_id, verified_at, is_active) values ($1,$2,$3,now(),true)",
      [user.id, channel, chatId]
    )
    return { user, channel, chatId, persona, locale, timezone, inboundIds: [] }
  } catch (error) {
    await deleteUser(user.id)
    throw error
  }
}
