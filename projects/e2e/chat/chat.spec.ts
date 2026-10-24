import { test, expect } from "@playwright/test"
import { setTimeout as pause } from "node:timers/promises"
import { sql } from "../support/db.ts"
import {
  createChatUser,
  deleteChatUser,
  energyUserId
} from "./support/chat-user.ts"
import { GROUP_MODE } from "./support/env.ts"
import {
  asReply,
  clearOutbox,
  cursor,
  send,
  waitForReply,
  expectNoReply,
  outbox,
  type Reply
} from "./support/channels.ts"
import {
  snapshot,
  dbDiff,
  sameBusinessRow,
  type Snapshot
} from "./support/db-expect.ts"
import {
  checkRules,
  plainText,
  emojiCount,
  sentenceCount,
  type RuleResult
} from "./support/rules.ts"
import {
  loadScenarios,
  validateCatalog,
  type Row,
  type ReplyExpectation
} from "./support/scenario.ts"
import { midnightReason } from "./support/time.ts"
import { loadCoreGroups, validateCoreGroups } from "./support/core.ts"
import { seedScenario, ageHistory } from "./support/seed.ts"
import { Transcript } from "./support/transcript.ts"

const scenarios = loadScenarios()
validateCatalog(scenarios)
const matches = (text: string, value: string) => {
  const pattern = /^\/(.*)\/([imu]*)$/.exec(value)
  return pattern
    ? new RegExp(pattern[1], pattern[2]).test(text)
    : text.includes(value)
}
function extraRules(
  reply: Reply,
  expected: ReplyExpectation,
  channel: string
): RuleResult[] {
  const raw = reply.texts.join("\n")
  const text = channel === "telegram" ? plainText(raw) : raw
  const errors: RuleResult[] = []
  const check = (good: boolean, message: string) => {
    if (!good) errors.push({ rule: "case", message })
  }
  if (expected.heading)
    check(
      matches(plainText(raw.split("\n")[0]), expected.heading),
      `Judul harus memuat ${expected.heading}`
    )
  for (const value of expected.contains ?? [])
    check(
      matches(
        value.includes("&lt;") ||
          value.includes("&amp;") ||
          value.includes("&gt;")
          ? raw
          : text,
        value
      ),
      `Balasan tidak memuat ${value}`
    )
  for (const value of expected.notContains ?? [])
    check(!matches(text, value), `Balasan memuat teks terlarang ${value}`)
  if (expected.lines !== undefined)
    check(
      text.split("\n").length === expected.lines,
      `Harus ${expected.lines} baris`
    )
  if (expected.maxLines !== undefined)
    check(
      text.split("\n").length <= expected.maxLines,
      `Maksimal ${expected.maxLines} baris`
    )
  if (expected.maxBullets !== undefined)
    check(
      (text.match(/^\s*[•*-] /gm) ?? []).length <= expected.maxBullets,
      `Maksimal ${expected.maxBullets} butir`
    )
  if (expected.maxSentences !== undefined)
    check(
      sentenceCount(text) <= expected.maxSentences,
      `Maksimal ${expected.maxSentences} kalimat`
    )
  if (expected.maxEmoji !== undefined)
    check(
      emojiCount(text) <= expected.maxEmoji,
      `Maksimal ${expected.maxEmoji} emoji`
    )
  if (expected.files !== undefined)
    check(
      reply.files.length === expected.files,
      `Harus ${expected.files} lampiran, aktual ${reply.files.length}`
    )
  if (expected.minBubbles !== undefined)
    check(
      reply.raw.length >= expected.minBubbles,
      `Minimal ${expected.minBubbles} bubble, aktual ${reply.raw.length}`
    )
  if (expected.bubbles !== undefined)
    check(
      reply.raw.length === expected.bubbles,
      `Harus ${expected.bubbles} bubble, aktual ${reply.raw.length}`
    )
  return errors
}

// E2E_CHAT_PROFILE=core runs one representative per behavior (chat/core.yaml):
// WhatsApp only unless the group asks for Telegram, first variant, once.
const core = process.env.E2E_CHAT_PROFILE === "core"
// E2E_CHAT_PROFILE=quick: every catalog case, WhatsApp only, first variant,
// once. Combine with --grep (e.g. npm run test:chat:cards).
const quick = process.env.E2E_CHAT_PROFILE === "quick"
const coreGroups = core ? loadCoreGroups() : []
if (core) validateCoreGroups(coreGroups, scenarios)
const coreReps = new Map(coreGroups.map((g) => [g.rep, g]))
const coreRepeat = Number(process.env.E2E_CHAT_REPEAT ?? 1)

for (const scenario of scenarios) {
  const group = coreReps.get(scenario.id)
  if (core && !group) continue
  const channels = !(core || quick) || group?.telegram
    ? scenario.channels
    : [scenario.channels.includes("whatsapp") ? "whatsapp" : scenario.channels[0]!]
  const inGroup = GROUP_MODE || scenario.chatType === "group"
  for (const channel of channels) {
    const repeat = core || quick ? coreRepeat : scenario.repeat ?? (scenario.source === "T" ? 1 : 3)
    const variants = scenario.variants ?? [{ name: "", turns: scenario.turns }]
    for (const variant of core || quick ? variants.slice(0, 1) : variants) {
      for (let run = 1; run <= repeat; run++) {
        test(`${scenario.id} [${channel}]${inGroup ? " [grup]" : ""} #${run} ${scenario.title}${variant.name ? ` (${variant.name})` : ""} ${scenario.tags.map((t) => `@${t}`).join(" ")}`, async ({
          browserName: _browserName
        }, info) => {
          info.annotations.push(
            { type: "source", description: scenario.source },
            { type: "catalog", description: scenario.ref }
          )
          for (const gap of scenario.knownGaps)
            info.annotations.push({ type: "known-gap", description: gap })
          // E2E_CHAT_INCLUDE_TARGET=1 runs @target cases to see how far the
          // product is from the target; they still count as failures.
          const skip = scenario.tags.some((t) =>
            (process.env.E2E_CHAT_INCLUDE_TARGET === "1" ? ["later", "manual"] : ["target", "later", "manual"]).includes(t)
          )
          if (skip)
            info.annotations.push({
              type: "skip-reason",
              description: scenario.reason
            })
          test.skip(skip, scenario.reason)
          const groupSkip = inGroup ? scenario.groupSkip : undefined
          if (groupSkip)
            info.annotations.push({ type: "skip-reason", description: groupSkip })
          test.skip(!!groupSkip, groupSkip)
          const midnight = midnightReason(
            variant.turns,
            scenario.user.timezone ?? "Asia/Jakarta"
          )
          test.skip(!!midnight, midnight)
          const ctx = await createChatUser({
            ...scenario.user,
            channel,
            group: inGroup
          })
          const transcript = new Transcript(
            scenario,
            channel,
            run,
            variant.name
          )
          let previous: Reply | undefined
          let receiptId: string | undefined
          try {
            const referenced = variant.name.startsWith("RSP-")
              ? scenarios.find((s) => s.id === variant.name)
              : undefined
            await seedScenario(
              ctx,
              referenced?.seed ?? scenario.seed,
              new Date()
            )
            await clearOutbox(ctx)
            for (const turn of variant.turns) {
              if (turn.after) {
                await ageHistory(ctx.user.id, Number(turn.after.slice(0, -1)))
                transcript.turns.push({
                  role: "time",
                  at: new Date().toISOString(),
                  text: `history aged ${turn.after}`
                })
                continue
              }
              if (turn.delayMs && !turn.burst) await pause(turn.delayMs)
              // A member may call the bot 5 times a day; scenarios can be longer.
              if (ctx.group)
                await sql(
                  "delete from group_member_usage where group_id = (select id from groups where workspace_user_id = $1)",
                  [ctx.user.id]
                )
              const before = await snapshot(ctx.user.id)
              const [energyBefore] = await sql(
                "select coalesce(sum(spent),0)::int as spent from energy_usage where user_id=$1",
                [energyUserId(ctx)]
              )
              const afterCursor = await cursor(ctx)
              const now = new Date()
              const replyTo = turn.replyTo
                ? previous?.raw.at(-1)?.id
                : undefined
              if (turn.replyTo && !replyTo)
                throw new Error(
                  "replyTo: previous requires a captured bot message"
                )
              const sentIds: string[] = []
              if (turn.burst) {
                for (const [index, text] of turn.burst.entries()) {
                  if (index) await pause(turn.delayMs ?? 400)
                  transcript.user(text)
                  sentIds.push(await send(ctx, { user: text }))
                }
              } else {
                transcript.user(
                  turn.user ??
                    turn.attachment?.caption ??
                    turn.waTypeOverride ??
                    "",
                  turn.attachment?.file
                )
                sentIds.push(await send(ctx, { ...turn, replyTo }))
              }
              let reply: Reply = asReply([])
              let deliveryError: string | undefined
              try {
                if (turn.expect.noReply)
                  await expectNoReply(ctx, { after: afterCursor })
                else reply = await waitForReply(ctx, { after: afterCursor })
              } catch (error) {
                deliveryError = String(error)
                reply = asReply(
                  (await outbox(ctx)).filter((m) => m.sequence > afterCursor)
                )
              }
              // Outbox can be populated just before the outbound DB transaction commits.
              if (!turn.expect.noReply && !deliveryError)
                await expect
                  .poll(
                    async () => {
                      const rows = await sql(
                        "select count(*)::int as n from agent_turns where user_id=$1 and channel_message_id=any($2::text[]) and completed_at is null",
                        [ctx.user.id, sentIds]
                      )
                      return rows[0].n
                    },
                    { timeout: 10_000 }
                  )
                  .toBe(0)
              const after = await snapshot(ctx.user.id)
              const saved = transcript.bot(reply)
              saved.expected = turn.expect
              saved.db = after
              saved.dbDiff = dbDiff(
                before,
                after,
                turn.expect.db,
                ctx.timezone,
                now
              )
              if (deliveryError)
                saved.failures.push({
                  rule: "delivery",
                  message: deliveryError
                })
              if (turn.expect.energyUnchanged) {
                const [energyAfter] = await sql(
                  "select coalesce(sum(spent),0)::int as spent from energy_usage where user_id=$1",
                  [energyUserId(ctx)]
                )
                if (energyAfter.spent !== energyBefore.spent)
                  saved.dbDiff.push({
                    table: "energy_usage",
                    message: "energy berubah untuk input yang harus diabaikan",
                    expected: energyBefore.spent,
                    actual: energyAfter.spent
                  })
              }
              const prefs = after.preferences[0]
              const user = after.users[0]
              ctx.persona =
                (prefs?.persona as typeof ctx.persona) ?? ctx.persona
              ctx.locale = (user?.locale as typeof ctx.locale) ?? ctx.locale
              const expected = turn.expect.reply
              if (expected && reply.raw.length) {
                const rows: Row[] = expected.listKind
                  ? after[expected.listKind].filter((r) => !r.deleted_at)
                  : expected.rules.includes("F-09")
                    ? after.items.filter((r) => !r.deleted_at)
                    : Object.entries(turn.expect.db ?? {}).flatMap(
                        ([table, exp]) => {
                          return after[table as keyof Snapshot].filter((r) => {
                            if (r.deleted_at) return false
                            const old = before[table as keyof Snapshot].find(
                              (b) => b.id === r.id
                            )
                            if (exp?.mutation === "create") return !old
                            if (exp?.mutation === "update")
                              return !sameBusinessRow(old, r)
                            return true
                          })
                        }
                      )
                const urls = Object.values(after)
                  .flat()
                  .flatMap((r) =>
                    Object.values(r)
                      .filter((v): v is string => typeof v === "string")
                      .flatMap((v) => v.match(/https?:\/\/[^\s<>]+/g) ?? [])
                  )
                const changedIds = [
                  "items",
                  "memories",
                  "transactions",
                  "attachments"
                ].flatMap((table) =>
                  after[table as keyof Snapshot]
                    .filter((r) => {
                      const old = before[table as keyof Snapshot].find(
                        (b) => b.id === r.id
                      )
                      return !!old && !sameBusinessRow(old, r)
                    })
                    .map((r) => String(r.id))
                )
                saved.failures.push(
                  ...checkRules(
                    reply,
                    {
                      ...ctx,
                      userName: ctx.user.displayName,
                      rows,
                      urls,
                      expected,
                      changedIds,
                      quotedId: receiptId,
                      otherChangedIds: changedIds.filter(
                        (id) => id !== receiptId
                      )
                    },
                    expected.rules
                  ),
                  ...extraRules(reply, expected, channel)
                )
              }
              // Group replies are read by every member: never the owner's own name.
              const ownerName = ctx.group?.owner.displayName.toLowerCase()
              if (
                ownerName &&
                reply.texts.some((t) => t.toLowerCase().includes(ownerName))
              )
                saved.failures.push({
                  rule: "group",
                  message: "Balasan grup memuat nama pribadi pemilik"
                })
              const createdIds = ["items", "memories", "transactions"].flatMap(
                (table) =>
                  after[table as keyof Snapshot]
                    .filter(
                      (r) =>
                        !before[table as keyof Snapshot].some(
                          (b) => b.id === r.id
                        )
                    )
                    .map((r) => String(r.id))
              )
              if (createdIds.length === 1) receiptId = createdIds[0]
              previous = reply
              // All DB and format problems for this turn are reported together.
              expect(
                [
                  ...saved.dbDiff.map(
                    (d) =>
                      `DB ${d.table}: ${d.message}\nexpected=${JSON.stringify(d.expected)}\nactual=${JSON.stringify(d.actual)}`
                  ),
                  ...saved.failures.map((f) => f.message)
                ],
                `Turn failed for ${scenario.id}`
              ).toEqual([])
            }
          } finally {
            try {
              transcript.usage = await sql(
                "select model, sum(tokens_in)::int as input_tokens, sum(tokens_out)::int as output_tokens, sum(cache_read_tokens)::int as cached_tokens, sum(cost_micro_usd)::text as cost_micro_usd from messages where user_id=$1 and direction='outbound' group by model",
                [ctx.user.id]
              )
              await transcript.attach(info)
            } finally {
              await deleteChatUser(ctx)
              await clearOutbox(ctx)
            }
          }
        })
      }
    }
  }
}
