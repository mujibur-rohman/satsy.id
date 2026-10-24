import {
  apiDotEnv,
  apiProcessEnv,
  DATABASE_URL,
  REDIS_URL,
  URLS,
  PORTS
} from "../../support/env.ts"

const value = (name: string, fallback = "") => process.env[name] ?? apiDotEnv[name] ?? fallback

/** Validate before prepare.mjs can migrate/build or Playwright can start a process. */
export function assertChatEnvironment() {
  if (process.env.E2E_CHAT_REAL_AI !== "1") {
    throw new Error("Chat E2E uses paid AI. Set E2E_CHAT_REAL_AI=1 explicitly to run it.")
  }
  if (new URL(DATABASE_URL).pathname !== "/satsy_e2e") {
    throw new Error("Chat E2E refuses any database other than satsy_e2e")
  }
  if (new URL(REDIS_URL).pathname !== "/9")
    throw new Error("Chat E2E requires isolated Redis index 9")
  const provider = value("AGENT_AI_PROVIDER", "openai")
  if (!["openai", "kie"].includes(provider)) throw new Error(`Unsupported AI provider: ${provider}`)
  const key = provider === "kie" ? "KIE_API_KEY" : "OPENAI_API_KEY"
  if (!value(key).trim()) throw new Error(`Chat E2E requires ${key} for provider ${provider}`)
  if (!value("OPENAI_API_KEY").trim())
    throw new Error(
      "Chat E2E also requires OPENAI_API_KEY for embeddings, vision, transcription and routing"
    )
  const endpoint = new URL(value("OPENAI_BASE_URL", "https://api.openai.com/v1"))
  if (
    ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname) ||
    endpoint.href.includes("/openai/v1")
  ) {
    throw new Error("Chat E2E requires a real OPENAI_BASE_URL, not the web-suite fake")
  }
}

export const CHAT_PORTS = {
  gateway: Number(process.env.E2E_CHAT_GATEWAY_PORT ?? PORTS.api + 1),
  agent: Number(process.env.E2E_CHAT_AGENT_HEALTH_PORT ?? PORTS.api + 3),
  ingest: Number(process.env.E2E_CHAT_INGEST_HEALTH_PORT ?? PORTS.api + 4)
}

export const chatEnv: Record<string, string> = {
  ...apiProcessEnv,
  TELEGRAM_BOT_TOKEN: "e2e-telegram-token",
  TELEGRAM_API_URL: `${URLS.mail}/telegram`,
  WAHA_HOOK_HMAC_KEY: "e2e-waha-hmac",
  // Group chats stay off in production until confirmed; E2E_CHAT_GROUP needs them on.
  WHATSAPP_GROUPS_ENABLED: "true",
  TELEGRAM_GROUP_PRIVACY_CONFIRMED: "true",
  GATEWAY_PORT: String(CHAT_PORTS.gateway),
  AGENT_AI_PROVIDER: value("AGENT_AI_PROVIDER", "openai"),
  OPENAI_API_KEY: value("OPENAI_API_KEY"),
  OPENAI_BASE_URL: value("OPENAI_BASE_URL", "https://api.openai.com/v1"),
  KIE_API_KEY: value("KIE_API_KEY"),
  // The same model/effort configuration as the developer's API; never downgrade silently.
  ...Object.fromEntries(
    Object.entries(apiDotEnv)
      .filter(([key]) => /^OPENAI_(MODEL_|.*MODEL$|EFFORT_|MAX_OUTPUT_)/.test(key))
      .map(([key, val]) => [key, process.env[key] ?? val])
  )
}

export const chatModelInfo = Object.fromEntries(
  Object.entries(chatEnv).filter(([key]) => key === "AGENT_AI_PROVIDER" || /MODEL/.test(key))
)

/** E2E_CHAT_GROUP=1 replays every private scenario inside an active group chat. */
export const GROUP_MODE = process.env.E2E_CHAT_GROUP === "1"
