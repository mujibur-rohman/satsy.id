import { envSchema, type Env } from './env.validation.js';

export interface AppConfig {
  nodeEnv: Env['NODE_ENV'];
  port: number;
  apiPrefix: string;
  swaggerEnabled: boolean;
  corsOrigins: string[];
  isProduction: boolean;
}

export interface DatabaseConfig {
  url: string;
  ssl: boolean;
  logging: boolean;
}

export interface SessionConfig {
  secret: string;
  ttlDays: number;
  cookieDomain?: string;
  webAppUrl: string;
}

export interface GoogleConfig {
  clientId?: string;
  clientSecret?: string;
  callbackUrl?: string;
  calendarCallbackUrl?: string;
  calendarTokenKey?: string;
  calendarWebhookUrl?: string;
}

export interface ChannelsConfig {
  wahaUrl?: string;
  wahaApiKey?: string;
  wahaSession?: string;
  wahaHookHmacKey?: string;
  gatewayPort?: number;
  gatewayHost?: string;
  telegramBotUsername?: string;
  telegramBotToken?: string;
  telegramApiUrl?: string;
  telegramGroupPrivacyConfirmed: boolean;
  whatsappGroupsEnabled: boolean;
  whatsappPoolNumber?: string;
  /** Jeda antar pesan keluar WhatsApp, diserialkan per nomor (F12 §6). */
  whatsappPaceMinMs?: number;
  whatsappPaceMaxMs?: number;
  /** Ambang lunak: dilewati hanya menghasilkan peringatan, tidak menahan. */
  whatsappHourlySoftLimit?: number;
  whatsappDailySoftLimit?: number;
  whatsappLimitEnforce?: boolean;
  /** Hari tanpa pesan masuk sebelum pengingat dijeda (F12 §6). */
  reminderInactivityDays?: number;
}

export type ReasoningEffort =
  'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface AgentConfig {
  provider?: 'openai' | 'kie';
  kieApiKey?: string;
  /** Retry on OpenAI when a Kie request fails. */
  kieFallbackOpenai?: boolean;
  routerMode?: 'off' | 'shadow' | 'enforce';
  routerPercent?: number;
  routerUsers?: string[];
  routerModel?: string;
  routerTimeoutMs?: number;
  /** Include tool arguments/results in agent_tool logs. Contains user data. */
  toolLogPayload?: boolean;
  apiKey?: string;
  /** Only the fair-use downgrade (F11 §5). Never the normal reply path. */
  degradedModel: string;
  complexModel: string;
  /** Plain filing. Must be a level `complexModel` actually accepts. */
  simpleTurnEffort: ReasoningEffort;
  /** Anything that has to reconstruct context before it can act. */
  complexTurnEffort: ReasoningEffort;
  maxOutputTokens: number;
  embeddingModel: string;
  transcribeModel: string;
  visionModel: string;
}

export interface StorageConfig {
  bucket?: string;
  region: string;
  endpoint?: string;
  forcePathStyle: boolean;
  accessKeyId?: string;
  secretAccessKey?: string;
}

export interface QueueConfig {
  redisUrl: string;
}

export interface BillingConfig {
  tripayApiKey?: string;
  tripayPrivateKey?: string;
  tripayMerchantCode?: string;
  tripayChannel: string;
  tripayCallbackUrl?: string;
  tripayBaseUrl: string;
}

export interface MailConfig {
  resendApiKey?: string;
  /** Development only: a local email catcher instead of Resend. */
  resendApiUrl?: string;
  from: string;
  replyTo?: string;
}

/** USD per 1M tokens, except `perAudioMinute` which is USD per minute. */
export interface ModelPrice {
  in?: number;
  cachedIn?: number;
  out?: number;
  perAudioMinute?: number;
}

export interface AdminConfig {
  apiKey?: string;
  previousApiKey?: string;
  corsOrigins: string[];
  alertTelegramChatId?: string;
  aiDailyBudgetUsd: number;
  /** Keyed by model id. Missing model = cost counted as zero, never guessed. */
  aiPricing: Record<string, ModelPrice>;
  usdIdrRate: number;
}

export interface VisitsConfig {
  ingestKey?: string;
}

export interface Configuration {
  app: AppConfig;
  database: DatabaseConfig;
  session: SessionConfig;
  google: GoogleConfig;
  channels: ChannelsConfig;
  queue: QueueConfig;
  agent: AgentConfig;
  storage: StorageConfig;
  billing: BillingConfig;
  mail: MailConfig;
  admin: AdminConfig;
  visits: VisitsConfig;
}

/**
 * Config factory. The env is already validated through `validateEnv` when
 * ConfigModule boots, so parsing here cannot fail — it only exists to get the
 * type-coerced values.
 */
export const configuration = (): Configuration => {
  const env = envSchema.parse(process.env);

  return {
    app: {
      nodeEnv: env.NODE_ENV,
      port: env.PORT,
      apiPrefix: env.API_PREFIX,
      swaggerEnabled: env.SWAGGER_ENABLED,
      corsOrigins: env.CORS_ORIGINS,
      isProduction: env.NODE_ENV === 'production',
    },
    database: {
      url: env.DATABASE_URL,
      ssl: env.DATABASE_SSL,
      logging: env.DATABASE_LOGGING,
    },
    session: {
      secret: env.SESSION_SECRET,
      ttlDays: env.SESSION_TTL_DAYS,
      cookieDomain: env.SESSION_COOKIE_DOMAIN,
      webAppUrl: env.WEB_APP_URL,
    },
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      callbackUrl: env.GOOGLE_CALLBACK_URL,
      calendarCallbackUrl: env.GOOGLE_CALENDAR_CALLBACK_URL,
      calendarTokenKey: env.GOOGLE_CALENDAR_TOKEN_KEY,
      calendarWebhookUrl: env.GOOGLE_CALENDAR_WEBHOOK_URL,
    },
    channels: {
      telegramBotUsername: env.TELEGRAM_BOT_USERNAME,
      telegramBotToken: env.TELEGRAM_BOT_TOKEN,
      telegramApiUrl: env.TELEGRAM_API_URL,
      telegramGroupPrivacyConfirmed: env.TELEGRAM_GROUP_PRIVACY_CONFIRMED,
      whatsappGroupsEnabled: env.WHATSAPP_GROUPS_ENABLED,
      whatsappPoolNumber: env.WHATSAPP_POOL_NUMBER,
      wahaUrl: env.WAHA_URL,
      wahaApiKey: env.WAHA_API_KEY,
      wahaSession: env.WAHA_SESSION,
      wahaHookHmacKey: env.WAHA_HOOK_HMAC_KEY,
      gatewayPort: env.GATEWAY_PORT,
      gatewayHost: env.GATEWAY_HOST,
      whatsappPaceMinMs: env.WHATSAPP_PACE_MIN_MS,
      whatsappPaceMaxMs: env.WHATSAPP_PACE_MAX_MS,
      whatsappHourlySoftLimit: env.WHATSAPP_HOURLY_SOFT_LIMIT,
      whatsappDailySoftLimit: env.WHATSAPP_DAILY_SOFT_LIMIT,
      whatsappLimitEnforce: env.WHATSAPP_LIMIT_ENFORCE,
      reminderInactivityDays: env.REMINDER_INACTIVITY_DAYS,
    },
    queue: {
      redisUrl: env.REDIS_URL,
    },
    agent: {
      routerMode: env.AGENT_ROUTER_MODE,
      routerPercent: env.AGENT_ROUTER_PERCENT,
      routerUsers: env.AGENT_ROUTER_USERS.split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      routerModel: env.OPENAI_MODEL_ROUTER,
      routerTimeoutMs: env.AGENT_ROUTER_TIMEOUT_MS,
      toolLogPayload: env.AGENT_TOOL_LOG_PAYLOAD,
      apiKey: env.OPENAI_API_KEY,
      provider: env.AGENT_AI_PROVIDER,
      kieApiKey: env.KIE_API_KEY,
      kieFallbackOpenai: env.KIE_FALLBACK_OPENAI,
      degradedModel: env.OPENAI_MODEL_DEGRADED,
      complexModel: env.OPENAI_MODEL_COMPLEX,
      simpleTurnEffort: env.OPENAI_EFFORT_SIMPLE,
      complexTurnEffort: env.OPENAI_EFFORT_COMPLEX,
      maxOutputTokens: env.OPENAI_MAX_OUTPUT_TOKENS,
      embeddingModel: env.OPENAI_EMBEDDING_MODEL,
      transcribeModel: env.OPENAI_TRANSCRIBE_MODEL,
      visionModel: env.OPENAI_VISION_MODEL,
    },
    storage: {
      bucket: env.S3_BUCKET,
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
    billing: {
      tripayApiKey: env.TRIPAY_API_KEY,
      tripayPrivateKey: env.TRIPAY_PRIVATE_KEY,
      tripayMerchantCode: env.TRIPAY_MERCHANT_CODE,
      tripayChannel: env.TRIPAY_CHANNEL,
      tripayCallbackUrl: env.TRIPAY_CALLBACK_URL,
      tripayBaseUrl: env.TRIPAY_IS_PRODUCTION
        ? 'https://tripay.co.id/api'
        : // Browser tests (projects/e2e) point this at a local fake. Never
          // honoured in production mode, so live payments cannot be redirected.
          (env.TRIPAY_API_URL ?? 'https://tripay.co.id/api-sandbox'),
    },
    mail: {
      resendApiKey: env.RESEND_API_KEY,
      resendApiUrl: env.RESEND_API_URL,
      from: env.MAIL_FROM,
      replyTo: env.MAIL_REPLY_TO,
    },
    admin: {
      apiKey: env.ADMIN_API_KEY,
      previousApiKey: env.ADMIN_API_KEY_PREVIOUS,
      corsOrigins: env.ADMIN_CORS_ORIGINS,
      alertTelegramChatId: env.ADMIN_ALERT_TELEGRAM_CHAT_ID,
      aiDailyBudgetUsd: env.ADMIN_AI_DAILY_BUDGET_USD,
      aiPricing: env.AI_PRICING as Record<string, ModelPrice>,
      usdIdrRate: env.USD_IDR_RATE,
    },
    visits: { ingestKey: env.VISIT_INGEST_KEY },
  };
};
