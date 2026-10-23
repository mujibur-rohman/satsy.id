import { createHmac } from "node:crypto"
import { SESSION_SECRET } from "./env.ts"

export const SESSION_COOKIE = "satsy_session"

const b64url = (input: string | Buffer) =>
  Buffer.from(input).toString("base64url")

/**
 * The same token SessionService.mintToken signs: HS256 over
 * `{ typ: "session", sub }`. Google is the only way in for a person, so the
 * tests sign one themselves instead of going through a consent screen.
 */
export function mintSessionToken(userId: string, ttlDays = 1): string {
  if (!SESSION_SECRET) {
    throw new Error("SESSION_SECRET missing from projects/api/.env")
  }
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))
  const payload = b64url(
    JSON.stringify({ typ: "session", sub: userId, iat: now, exp: now + ttlDays * 86_400 })
  )
  const signature = createHmac("sha256", SESSION_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url")
  return `${header}.${payload}.${signature}`
}
