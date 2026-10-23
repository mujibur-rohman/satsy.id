/**
 * Runs one piece of backend work directly against the test stack, for the
 * parts of a web flow that happen somewhere a browser cannot reach.
 *
 *   node scripts/backend.mjs plan-reminder [ISO date to pretend is now]
 *   node scripts/backend.mjs storage-retention [ISO date]
 *       The scheduler's sweeps, once, now. It only sweeps hourly on its own.
 *   node scripts/backend.mjs redeem-link <code> <telegram|whatsapp> <chat user id>
 *       What the bot does when someone sends it a link code.
 *   node scripts/backend.mjs sign-up <email> <name>
 *       The part of Google sign-in after Google: creates the account and
 *       queues the welcome email (AuthService's own upsert).
 *   node scripts/backend.mjs whatsapp-outage [ISO date]
 *       One WhatsAppOutageService check, optionally pretending it is that time.
 *   node scripts/backend.mjs encrypt-calendar-token <refresh token>
 *       A Google refresh token sealed the way CalendarTokenService stores it.
 *
 * Must run with cwd = projects/api and the env from support/env.ts; the
 * helpers in support/backend.ts do both. Mail it queues is sent by the
 * scheduler the test run already started.
 */
import { createRequire } from "node:module"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

const TASKS = {
  "plan-reminder": {
    module: ["modules/billing/plan-reminder.module.js", "PlanReminderModule"],
    service: ["modules/billing/plan-reminder.service.js", "PlanReminderService"],
    // Bootstrapping already swept once with the real clock; this pass is the
    // one with the pretend date, when one was given.
    run: (service, [at]) => (at ? service.sweep(new Date(at)) : undefined),
  },
  "storage-retention": {
    module: ["modules/storage-retention/storage-retention.module.js", "StorageRetentionModule"],
    service: ["modules/storage-retention/storage-retention.service.js", "StorageRetentionService"],
    run: (service, [at]) => (at ? service.sweep(new Date(at)) : undefined),
  },
  "redeem-link": {
    module: ["modules/channels/channels.module.js", "ChannelsModule"],
    service: ["modules/channels/channel-linking.service.js", "ChannelLinkingService"],
    run: async (service, [code, channel, channelUserId]) => {
      const { link } = await service.redeem({ code, channel, channelUserId, channelUsername: "qa_bot_user" })
      return { linkId: link.id }
    },
  },
  "sign-up": {
    module: ["modules/auth/auth.module.js", "AuthModule"],
    service: ["modules/auth/auth.service.js", "AuthService"],
    run: async (service, [email, name]) => {
      const user = await service.upsert({ googleSub: `e2e-${email}`, email, displayName: name }, "Asia/Jakarta", "id-ID")
      return { userId: user.id }
    },
  },
  "whatsapp-outage": {
    module: ["modules/gateway/whatsapp/whatsapp-outage.module.js", "WhatsAppOutageModule"],
    service: ["modules/gateway/whatsapp/whatsapp-outage.service.js", "WhatsAppOutageService"],
    run: async (service, [at]) => {
      const health = await service.channels.get("whatsapp")?.health()
      return { emailed: await service.check(at ? new Date(at) : new Date()), health: health ?? "no whatsapp adapter" }
    },
  },
  "encrypt-calendar-token": {
    // Not exported by any module, so it is built straight from config.
    standalone: ["modules/calendar/calendar-token.service.js", "CalendarTokenService"],
    run: (service, [token]) => ({ envelope: service.encrypt(token) }),
  },
}

const [name, ...rest] = process.argv.slice(2)
const task = TASKS[name]
if (!task) {
  console.error(`unknown task "${name}"; pick from ${Object.keys(TASKS).join(", ")}`)
  process.exit(2)
}

const apiDir = process.cwd()
const dist = (path) => pathToFileURL(resolve(apiDir, "dist", path)).href
const requireFromApi = createRequire(resolve(apiDir, "package.json"))
const load = (pkg) => import(pathToFileURL(requireFromApi.resolve(pkg)).href)

const [{ Module }, { NestFactory }, { ConfigModule }] = await Promise.all([
  load("@nestjs/common"),
  load("@nestjs/core"),
  load("@nestjs/config"),
])
const { configuration } = await import(dist("config/configuration.js"))
const { validateEnv } = await import(dist("config/env.validation.js"))
const { DatabaseModule } = await import(dist("database/database.module.js"))
const feature = task.module ? (await import(dist(task.module[0])))[task.module[1]] : null
const Service = (await import(dist((task.service ?? task.standalone)[0])))[(task.service ?? task.standalone)[1]]

class TaskModule {}
Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, load: [configuration], validate: validateEnv, envFilePath: [".env"] }),
    ...(feature ? [DatabaseModule, feature] : []),
  ],
})(TaskModule)

const app = await NestFactory.createApplicationContext(TaskModule, { logger: ["error", "warn"] })
let result
try {
  const service = task.standalone ? new Service(app.get((await load("@nestjs/config")).ConfigService)) : app.get(Service)
  result = await task.run(service, rest)
} catch (error) {
  // The test reads this line to assert on refusals (spent code, and so on).
  console.log(JSON.stringify({ ok: false, error: error?.response?.message ?? error?.message ?? String(error), status: error?.status ?? null }))
  await app.close()
  process.exit(0)
}
await app.close()
console.log(JSON.stringify({ ok: true, ...(result ?? {}) }))
