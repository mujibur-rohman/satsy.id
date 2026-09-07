import { envSchema, vaultKeys, type Env } from './env.validation.js';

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
}

export interface ChannelsConfig {
  telegramBotUsername?: string;
  telegramBotToken?: string;
  whatsappPoolNumber?: string;
}

export interface AgentConfig {
  apiKey?: string;
  simpleModel: string;
  complexModel: string;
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

export interface VaultConfig {
  /** Base64, 32 bytes each. The first encrypts; all of them can decrypt. */
  keys: string[];
}

export interface BillingConfig {
  tripayApiKey?: string;
  tripayPrivateKey?: string;
  tripayMerchantCode?: string;
  tripayChannel: string;
  tripayBaseUrl: string;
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
  vault: VaultConfig;
  billing: BillingConfig;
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
    },
    channels: {
      telegramBotUsername: env.TELEGRAM_BOT_USERNAME,
      telegramBotToken: env.TELEGRAM_BOT_TOKEN,
      whatsappPoolNumber: env.WHATSAPP_POOL_NUMBER,
    },
    queue: {
      redisUrl: env.REDIS_URL,
    },
    agent: {
      apiKey: env.OPENAI_API_KEY,
      simpleModel: env.OPENAI_MODEL_SIMPLE,
      complexModel: env.OPENAI_MODEL_COMPLEX,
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
    vault: {
      keys: vaultKeys(env.VAULT_ENCRYPTION_KEY),
    },
    billing: {
      tripayApiKey: env.TRIPAY_API_KEY,
      tripayPrivateKey: env.TRIPAY_PRIVATE_KEY,
      tripayMerchantCode: env.TRIPAY_MERCHANT_CODE,
      tripayChannel: env.TRIPAY_CHANNEL,
      tripayBaseUrl: env.TRIPAY_IS_PRODUCTION
        ? 'https://tripay.co.id/api'
        : 'https://tripay.co.id/api-sandbox',
    },
  };
};
