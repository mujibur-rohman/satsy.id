/**
 * The isolated stack the browser tests run against.
 *
 * Its own ports, database and Redis index, so `npm run dev` can keep running
 * beside it and nothing a test creates lands in the development data. Mail
 * goes to a local catcher, never to Resend.
 */
import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))

export const E2E_ROOT = resolve(here, "..")
export const API_DIR = resolve(E2E_ROOT, "../api")
export const APP_DIR = resolve(E2E_ROOT, "../app")

/** `KEY=value` lines; good enough for the files this repo keeps. */
function parseEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {}
  const out: Record<string, string> = {}
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (!match) continue
    out[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2")
  }
  return out
}

/** The developer's API env. Secrets come from here, endpoints are overridden below. */
export const apiDotEnv = parseEnvFile(resolve(API_DIR, ".env"))

export const PORTS = {
  web: Number(process.env.E2E_WEB_PORT ?? 3010),
  api: Number(process.env.E2E_API_PORT ?? 3110),
  mail: Number(process.env.E2E_MAIL_PORT ?? 3999),
  /** Health answer for the scheduler, which has no port of its own. */
  scheduler: Number(process.env.E2E_SCHEDULER_PORT ?? 3112),
}

export const URLS = {
  web: `http://localhost:${PORTS.web}`,
  api: `http://localhost:${PORTS.api}/api/v1`,
  mail: `http://localhost:${PORTS.mail}`,
}

const devDatabaseUrl =
  apiDotEnv.DATABASE_URL ?? "postgresql://satsy:satsy@localhost:5433/satsy"

/** Same server as development, separate database. */
export const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? devDatabaseUrl.replace(/\/[^/?]+(\?|$)/, "/satsy_e2e$1")

/** Same Redis, separate logical database, so queues never mix with dev. */
export const REDIS_URL =
  process.env.E2E_REDIS_URL ??
  `${(apiDotEnv.REDIS_URL ?? "redis://localhost:6380").replace(/\/\d+$/, "")}/9`

export const SESSION_SECRET = apiDotEnv.SESSION_SECRET ?? ""

/** Credentials for the Tripay fake. Never real ones: the fake checks nothing. */
export const TRIPAY_FAKE = {
  apiKey: "DEV-e2e-fake",
  privateKey: "e2e-fake-private-key",
  merchantCode: "T0000",
}

/**
 * Env for every API process the tests start. Process env wins over `.env`
 * for both Nest and `node --env-file`, so these overrides are enough.
 */
export const apiProcessEnv: Record<string, string> = {
  NODE_ENV: "development",
  PORT: String(PORTS.api),
  DATABASE_URL,
  REDIS_URL,
  WEB_APP_URL: URLS.web,
  CORS_ORIGINS: URLS.web,
  SESSION_COOKIE_DOMAIN: "",
  RESEND_API_URL: `${URLS.mail}/emails`,
  // A key has to exist or the client only logs; the catcher accepts any.
  RESEND_API_KEY: "re_e2e_catcher",
  // Chat is tested elsewhere: no bot polling, no WhatsApp.
  TELEGRAM_BOT_TOKEN: "",
  // WhatsApp gateway fake: session health only, sending is not faked.
  WAHA_URL: URLS.mail,
  WAHA_API_KEY: "e2e-waha",
  WAHA_SESSION: "default",
  // The number the onboarding handoff shows for WhatsApp linking.
  WHATSAPP_POOL_NUMBER: "+6281100000000",
  TELEGRAM_BOT_USERNAME: "satsy_e2e_bot",
  GATEWAY_PORT: String(PORTS.api + 1),
  GOOGLE_CALENDAR_WEBHOOK_URL: "",
  TRIPAY_IS_PRODUCTION: "false",
  TRIPAY_API_URL: `${URLS.mail}/tripay`,
  TRIPAY_API_KEY: TRIPAY_FAKE.apiKey,
  TRIPAY_PRIVATE_KEY: TRIPAY_FAKE.privateKey,
  TRIPAY_MERCHANT_CODE: TRIPAY_FAKE.merchantCode,
  TRIPAY_CHANNEL: "QRIS2",
  TRIPAY_CALLBACK_URL: `${URLS.api}/billing/webhooks/tripay`,
  // Embeddings come from the fake; nothing reaches OpenAI with a real key.
  OPENAI_API_KEY: "sk-e2e-fake",
  OPENAI_BASE_URL: `${URLS.mail}/openai/v1`,
  KIE_API_KEY: "",
  AGENT_AI_PROVIDER: "openai",
  // Uploads go to the S3 fake, never to the real R2 bucket.
  S3_BUCKET: "satsy-e2e",
  S3_REGION: "us-east-1",
  S3_ENDPOINT: `${URLS.mail}/s3`,
  S3_FORCE_PATH_STYLE: "true",
  S3_ACCESS_KEY_ID: "e2e",
  S3_SECRET_ACCESS_KEY: "e2e-secret",
}

export const fakeServicesEnv: Record<string, string> = {
  E2E_MAIL_PORT: String(PORTS.mail),
  TRIPAY_PRIVATE_KEY: TRIPAY_FAKE.privateKey,
  E2E_TRIPAY_CALLBACK_URL: `${URLS.api}/billing/webhooks/tripay`,
}

export const webProcessEnv: Record<string, string> = {
  NEXT_PUBLIC_API_URL: URLS.api,
  NEXT_DIST_DIR: ".next-e2e",
  PORT: String(PORTS.web),
}
