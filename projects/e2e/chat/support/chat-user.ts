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
  /** Whose data the bot reads and writes: the person, or the group workspace. */
  user: TestUser
  channel: Channel
  /** Where messages arrive and replies go: the private chat or the group chat. */
  chatId: string
  persona: "ringkas" | "ramah" | "tegas"
  locale: "id-ID" | "en-US"
  timezone: string
  inboundIds: string[]
  /** Set in group mode only. */
  group?: {
    /** The Max admin who owns the group and pays its energy. */
    owner: TestUser
    /** The owner's own chat ID, used as the group message sender. */
    senderId: string
  }
}

const privateChatId = (channel: Channel) =>
  channel === "whatsapp"
    ? `62899${String(randomInt(100_000_000)).padStart(8, "0")}@c.us`
    : String(randomInt(700_000_000, 2_000_000_000))
const groupChatId = (channel: Channel) =>
  channel === "whatsapp"
    ? `120363${String(randomInt(1_000_000_000_000)).padStart(12, "0")}@g.us`
    : `-100${randomInt(1_000_000_000, 2_000_000_000)}`

/** Whose energy a turn spends: a group spends its owner's. */
export const energyUserId = (ctx: ChatContext) => ctx.group?.owner.id ?? ctx.user.id

/** Deletes everything the context created. Deleting the owner cascades to the group and its workspace. */
export async function deleteChatUser(ctx: ChatContext) {
  await deleteUser(ctx.group?.owner.id ?? ctx.user.id)
}

export async function createChatUser(
  options: TestUserOptions & {
    channel: Channel
    persona?: ChatContext["persona"]
    group?: boolean
  }
): Promise<ChatContext> {
  const { channel, persona = "ramah", locale = "id-ID", timezone = "Asia/Jakarta" } = options
  const user = await createUser({
    ...options,
    // A group needs a Max owner; the scenario's plan has no meaning there.
    plan: options.group ? "max" : options.plan ?? "pro",
    primaryChannel: channel
  })
  try {
    const chatId = privateChatId(channel)
    await sql(
      "insert into user_preferences (user_id, persona) values ($1,$2) on conflict (user_id) do update set persona = excluded.persona",
      [user.id, persona]
    )
    await sql(
      "insert into channel_links (user_id, channel, channel_user_id, verified_at, is_active) values ($1,$2,$3,now(),true)",
      [user.id, channel, chatId]
    )
    if (!options.group)
      return { user, channel, chatId, persona, locale, timezone, inboundIds: [] }
    const group = await activeGroup(user, channel, persona, locale, timezone)
    return {
      user: group.workspace,
      channel,
      chatId: group.chatId,
      persona,
      locale,
      timezone,
      inboundIds: [],
      group: { owner: user, senderId: chatId }
    }
  } catch (error) {
    await deleteUser(user.id)
    throw error
  }
}

/**
 * The rows GroupsService.activate() writes after a valid /sambunggrup, so a
 * test starts in an already active group. Activation itself is not under test.
 */
async function activeGroup(
  owner: TestUser,
  channel: Channel,
  persona: ChatContext["persona"],
  locale: string,
  timezone: string
): Promise<{ workspace: TestUser; chatId: string }> {
  const chatId = groupChatId(channel)
  // Must not contain the owner name, so a leaked personal name is detectable.
  const title = `Grup Arisan ${owner.displayName.replace(/^QA /, "")}`
  const [group] = await sql<{ id: string }>(
    "insert into groups (channel, channel_group_id, status) values ($1,$2,'pending') returning id",
    [channel, chatId]
  )
  const [workspace] = await sql<{ id: string }>(
    `insert into users (google_sub, email, display_name, timezone, locale, plan, primary_channel, account_kind)
     values ($1,$2,$3,$4,$5,'max',$6,'group') returning id`,
    [`group:${group.id}`, `group-${group.id}@internal.invalid`, title, timezone, locale, channel]
  )
  await sql("insert into user_preferences (user_id, persona) values ($1,$2)", [workspace.id, persona])
  await sql(
    "insert into channel_links (user_id, channel, channel_user_id, verified_at, is_active) values ($1,$2,$3,now(),true)",
    [workspace.id, channel, chatId]
  )
  await sql(
    `update groups set owner_user_id = $1, title = $2, status = 'active', workspace_user_id = $3,
       activated_at = now(), pending_expires_at = null where id = $4`,
    [owner.id, title, workspace.id, group.id]
  )
  return {
    workspace: { id: workspace.id, email: `group-${group.id}@internal.invalid`, displayName: title },
    chatId
  }
}
