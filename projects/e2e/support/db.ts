import { randomUUID } from "node:crypto"
import pg from "pg"
import { DATABASE_URL } from "./env.ts"

let pool: pg.Pool | null = null

/** One small pool per worker process. */
export function db(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: DATABASE_URL, max: 3 })
  return pool
}

export async function sql<T extends pg.QueryResultRow = Record<string, unknown>>(
  text: string,
  values: unknown[] = []
): Promise<T[]> {
  return (await db().query<T>(text, values)).rows
}

export type Tier = "free" | "small" | "pro" | "max"
export type Period = "monthly" | "yearly"

export interface TestUserOptions {
  displayName?: string
  /** false leaves the user at the start of onboarding. */
  onboarded?: boolean
  /** Last onboarding step completed, for users mid-onboarding. */
  onboardingStep?: "survey" | "plan" | "channels" | null
  plan?: Tier
  period?: Period
  /** Paid plans default to 30 days from now. */
  planExpiresAt?: Date | null
  planCanceledAt?: Date | null
  storagePurgeAt?: Date | null
  locale?: "id-ID" | "en-US"
  timezone?: string
  primaryChannel?: "telegram" | "whatsapp"
}

export interface TestUser {
  id: string
  email: string
  displayName: string
}

/** What the plans really cost (BillingService prices), so upgrade quotes come out right. */
const PRICE: Record<Exclude<Tier, "free">, Record<Period, number>> = {
  small: { monthly: 15_000, yearly: 150_000 },
  pro: { monthly: 29_000, yearly: 249_000 },
  max: { monthly: 49_000, yearly: 419_000 },
}

/**
 * A fresh account straight in the database. Every test gets its own, so tests
 * never depend on each other's leftovers and can run in parallel.
 */
export async function createUser(options: TestUserOptions = {}): Promise<TestUser> {
  const tag = randomUUID().slice(0, 8)
  const email = `qa+${tag}@satsy.test`
  const displayName = options.displayName ?? `QA ${tag}`
  const plan = options.plan ?? "free"
  const paid = plan !== "free"
  const expires =
    options.planExpiresAt !== undefined
      ? options.planExpiresAt
      : paid
        ? new Date(Date.now() + 30 * 86_400_000)
        : null
  const onboarded = options.onboarded ?? true

  const [row] = await sql<{ id: string }>(
    `insert into users (google_sub, email, display_name, timezone, locale, plan,
       plan_expires_at, plan_canceled_at, storage_purge_at, primary_channel,
       onboarding_step, onboarded_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
    [
      `e2e-${randomUUID()}`,
      email,
      displayName,
      options.timezone ?? "Asia/Jakarta",
      options.locale ?? "id-ID",
      plan,
      expires,
      options.planCanceledAt ?? null,
      options.storagePurgeAt ?? null,
      options.primaryChannel ?? "telegram",
      options.onboardingStep !== undefined ? options.onboardingStep : onboarded ? "channels" : null,
      onboarded ? new Date() : null,
    ]
  )

  if (paid && expires) {
    const period = options.period ?? "monthly"
    const start = new Date(expires.getTime() - (period === "yearly" ? 365 : 30) * 86_400_000)
    await sql(
      `insert into subscriptions (user_id, plan, status, price_idr, current_period_start, current_period_end)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        row.id,
        `${plan}_${period}`,
        "active",
        PRICE[plan][period],
        start,
        expires,
      ]
    )
  }

  return { id: row.id, email, displayName }
}

/** Cascades to everything the user owns. */
export async function deleteUser(id: string): Promise<void> {
  await sql("delete from users where id = $1", [id])
}

/** The `users` columns tests look at. */
export interface UserRow {
  id: string
  email: string
  display_name: string | null
  timezone: string
  locale: string
  plan: Tier
  plan_expires_at: Date | null
  plan_canceled_at: Date | null
  storage_purge_at: Date | null
  primary_channel: "telegram" | "whatsapp"
  onboarding_step: string | null
  onboarded_at: Date | null
  deleted_at: Date | null
}

export async function userRow(id: string): Promise<UserRow> {
  const [row] = await sql<UserRow & Record<string, unknown>>("select * from users where id = $1", [id])
  return row
}
