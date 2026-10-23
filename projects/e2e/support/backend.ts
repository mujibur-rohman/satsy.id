import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { API_DIR, E2E_ROOT, apiProcessEnv } from "./env.ts"

/** Runs scripts/backend.mjs and returns its last JSON line. */
function backend(args: string[]): { ok: boolean; error?: string; status?: number; [key: string]: unknown } {
  const out = execFileSync("node", [resolve(E2E_ROOT, "scripts/backend.mjs"), ...args], {
    cwd: API_DIR,
    env: { ...process.env, ...apiProcessEnv },
    encoding: "utf8",
    timeout: 60_000,
  })
  const last = out.trim().split("\n").filter((l) => l.startsWith("{")).at(-1)
  return last ? JSON.parse(last) : { ok: false, error: out }
}

export type Sweep = "plan-reminder" | "storage-retention"

/** Runs a scheduler sweep once, optionally pretending it is `now`. */
export function runSweep(name: Sweep, now?: Date) {
  return backend(now ? [name, now.toISOString()] : [name])
}

/** What the bot does when a user sends it their link code. */
export function redeemLinkCode(code: string, channel: "telegram" | "whatsapp", chatUserId: string) {
  return backend(["redeem-link", code, channel, chatUserId])
}

/** A refresh token encrypted with the stack's GOOGLE_CALENDAR_TOKEN_KEY. */
export function encryptCalendarToken(token: string): string {
  const result = backend(["encrypt-calendar-token", token])
  if (!result.ok) throw new Error(`encrypt-calendar-token: ${result.error}`)
  return result.envelope as string
}

/** Google sign-in after the consent screen: the account is made and welcomed. */
export function signUpAfterGoogle(email: string, name: string): string {
  const result = backend(["sign-up", email, name])
  if (!result.ok) throw new Error(`sign-up: ${result.error}`)
  return result.userId as string
}

/** One WhatsApp health check, as the scheduler runs every five minutes. */
export function checkWhatsAppOutage(at?: Date) {
  return backend(at ? ["whatsapp-outage", at.toISOString()] : ["whatsapp-outage"])
}
