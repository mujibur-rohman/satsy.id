import { z } from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'staging', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3100),
    API_PREFIX: z.string().default('api'),
    SWAGGER_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),

    // No default: an API without a database is not a degraded API, it is a
    // broken one. Better to fail at boot than to serve 500s.
    DATABASE_URL: z.string().url(),
    DATABASE_SSL: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    DATABASE_LOGGING: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),

    // Signs the session cookie and the OAuth `state`. Rotating it logs everyone
    // out, which is the only revocation a stateless session has.
    SESSION_SECRET: z.string().min(32),
    SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    // Empty = host-only cookie. Set to `.satsy.id` once the dashboard and the API
    // live on different subdomains.
    SESSION_COOKIE_DOMAIN: z.string().optional(),

    // Where the browser lands after Google sends it back here.
    WEB_APP_URL: z.string().url().default('http://localhost:3000'),

    // Optional in development so the API boots without Google credentials; the
    // refinement below makes them mandatory in production.
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GOOGLE_CALLBACK_URL: z.string().url().optional(),
    GOOGLE_CALENDAR_CALLBACK_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),
    GOOGLE_CALENDAR_TOKEN_KEY: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .string()
        .refine(
          (value) => Buffer.from(value, 'base64').length === 32,
          'must be a base64-encoded 32-byte key',
        )
        .optional(),
    ),
    GOOGLE_CALENDAR_WEBHOOK_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .string()
        .url()
        .refine(
          (value) => new URL(value).protocol === 'https:',
          'must use HTTPS',
        )
        .optional(),
    ),

    // Builds the `https://t.me/<bot>?start=lnk_...` deep link of F01 §4.6.
    TELEGRAM_BOT_USERNAME: z.string().optional(),

    // The pool number a user sends their code to (F01 §4.8). One number for
    // now; F12 replaces this with assignment out of a health-aware pool.
    WHATSAPP_POOL_NUMBER: z.string().optional(),

    // From @BotFather. Without it the gateway starts and stays idle rather
    // than crash-looping.
    TELEGRAM_BOT_TOKEN: z.string().optional(),
    TELEGRAM_API_URL: z.string().url().default('https://api.telegram.org'),
    TELEGRAM_GROUP_PRIVACY_CONFIRMED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    WHATSAPP_GROUPS_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),

    // Holds the delayed reminder jobs. A lost job is a reminder that never
    // fires, so this is not a cache.
    REDIS_URL: z.string().url(),

    // Optional in development so everything else runs without a key; the
    // agent answers that it is unavailable rather than the process refusing
    // to start.
    WAHA_URL: z.string().url().default('http://localhost:3200'),
    WAHA_API_KEY: z.string().optional(),
    WAHA_SESSION: z.string().min(1).default('default'),
    WAHA_HOOK_HMAC_KEY: z.string().optional(),
    GATEWAY_PORT: z.coerce.number().int().min(1).max(65535).default(3101),
    GATEWAY_HOST: z.string().default('0.0.0.0'),

    // Jeda antar pesan keluar WhatsApp (F12 §6). Diserialkan per nomor lewat
    // Redis, bukan sekadar sleep: sepuluh pengirim bersamaan harus antre, bukan
    // tidur paralel lalu meledak serentak.
    WHATSAPP_PACE_MIN_MS: z.coerce
      .number()
      .int()
      .min(0)
      .max(60_000)
      .default(1000),
    WHATSAPP_PACE_MAX_MS: z.coerce
      .number()
      .int()
      .min(0)
      .max(60_000)
      .default(4000),
    // Ambang lunak: dilewati hanya menghasilkan peringatan di log, tidak pernah
    // menahan pesan. Angka di F12 §4 adalah model tanpa data lapangan — ini
    // yang mengumpulkan datanya sebelum batasnya dibuat mengikat.
    WHATSAPP_HOURLY_SOFT_LIMIT: z.coerce.number().int().min(1).default(40),
    WHATSAPP_DAILY_SOFT_LIMIT: z.coerce.number().int().min(1).default(500),
    // Tempat penahanan nanti dipasang. Belum dibaca oleh kode mana pun.
    WHATSAPP_LIMIT_ENFORCE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),

    // Pengingat berhenti setelah sekian hari tanpa satu pun pesan masuk
    // (F12 §6). Pesan keluar yang tidak pernah dibalas menarik reply rate
    // seluruh nomor ke bawah, dan reply rate lebih menentukan daripada volume.
    REMINDER_INACTIVITY_DAYS: z.coerce
      .number()
      .int()
      .min(1)
      .max(365)
      .default(30),
    OPENAI_API_KEY: z.string().optional(),
    AGENT_AI_PROVIDER: z.enum(['openai', 'kie']).default('openai'),
    KIE_API_KEY: z.string().trim().optional(),
    // When Kie fails (down, 5xx, timeout, bad reply), retry the same turn on
    // OpenAI. Needs OPENAI_API_KEY.
    KIE_FALLBACK_OPENAI: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    // Model ids live in config, not in code: 04-desain-ai-agent.md §1 leaves
    // the routing choice open pending a quality test of Terra, and that is a
    // business decision that should not need a deploy.
    //
    // COMPLEX answers every reply a user reads. There is no second tier on
    // that path any more — switching models mid-conversation is what made
    // satsy sound like a different assistant every other message (§1.1).
    //
    // DEGRADED is the fair-use downgrade past the monthly turn budget
    // (F11 §5), and nothing else. It was called _SIMPLE while it still routed
    // ~70% of turns; the name outlived the behaviour by one commit.
    OPENAI_MODEL_DEGRADED: z.string().default('gpt-4o-mini'),
    AGENT_ROUTER_MODE: z.enum(['off', 'shadow', 'enforce']).default('enforce'),
    AGENT_ROUTER_PERCENT: z.coerce.number().int().min(0).max(100).default(100),
    AGENT_ROUTER_USERS: z.string().default(''),
    OPENAI_MODEL_ROUTER: z.string().default('gpt-4o-mini'),
    // Adds tool arguments and results to the agent_tool log line. They hold
    // user data, so keep this off outside debugging.
    AGENT_TOOL_LOG_PAYLOAD: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    AGENT_ROUTER_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(100)
      .max(30000)
      .default(8000),
    OPENAI_MODEL_COMPLEX: z.string().default('gpt-5.6-sol'),
    // Reasoning effort belongs next to the model id, not in the router.
    //
    // Which levels a model accepts is a property of that model: `gpt-5.6-sol`
    // takes `minimal`, `gpt-5.6-luna` rejects it and offers `none` instead.
    // Hard-coding a level while the model id stays configurable means every
    // turn 400s the moment someone changes one env var — which is exactly
    // what happened.
    //
    // The enum below is the union of every level these models are known to
    // accept, so a typo fails at boot. A level the *chosen model* does not
    // support still cannot be caught here; only the API knows that, and only
    // at request time. Both default to `low`, which every model accepts.
    OPENAI_EFFORT_SIMPLE: z
      .enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'])
      .default('low'),
    OPENAI_EFFORT_COMPLEX: z
      .enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'])
      .default('low'),
    OPENAI_MAX_OUTPUT_TOKENS: z.coerce
      .number()
      .int()
      .min(256)
      .max(32_000)
      .default(4096),
    // Shortened to the width of memories.embedding. Changing that width is a
    // migration, so the dimension count itself is not configurable.
    OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-large'),
    // Speech-to-text for voice notes (F02 §4). Indonesian with English code
    // switching is the case that decides this choice, so it stays in config
    // until a real recording says which model wins.
    OPENAI_TRANSCRIBE_MODEL: z.string().default('gpt-4o-mini-transcribe'),
    // Reading photos: receipts, whiteboards, business cards (F02 §4). Small
    // and multimodal, because the model that reads the picture is not the one
    // that decides what to do about it — the agent does that, on the text.
    OPENAI_VISION_MODEL: z.string().default('gpt-4o-mini'),

    // AWS S3 holds the media a user sends. Optional in development: without a
    // bucket satsy tells the user it cannot listen yet rather than the process
    // refusing to start.
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().default('ap-southeast-1'),
    // Set for MinIO in development, or any other S3-compatible store.
    S3_ENDPOINT: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),
    S3_FORCE_PATH_STYLE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    // Left empty on EC2/ECS, where the instance role supplies them.
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),

    TRIPAY_API_KEY: z.string().optional(),
    TRIPAY_PRIVATE_KEY: z.string().optional(),
    TRIPAY_MERCHANT_CODE: z.string().optional(),
    /** Channel preselected at checkout. Every active Tripay channel is offered. */
    TRIPAY_CHANNEL: z.string().default('QRIS2'),
    /**
     * Sent with every transaction so the callback does not depend on the URL
     * saved in the Tripay dashboard. Empty = use the dashboard setting.
     */
    TRIPAY_CALLBACK_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),
    // Development only: a local Tripay fake for browser tests (projects/e2e).
    TRIPAY_API_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),
    TRIPAY_IS_PRODUCTION: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),

    // Transactional email through Resend. Optional: without a key, development
    // logs the message instead of sending it, and production fails the job so
    // an unsent email shows up as a failure rather than disappearing.
    RESEND_API_KEY: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().startsWith('re_').optional(),
    ),
    // The domain in this address must be verified in Resend, or every send
    // is rejected with 403.
    MAIL_FROM: z.string().min(3).default('Satsy <noreply@satsy.id>'),
    // Points mail at a local catcher for browser tests (projects/e2e). Ignored
    // in production, so a stray value there can never redirect real email.
    RESEND_API_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),
    MAIL_REPLY_TO: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().email().optional(),
    ),

    // Admin app (admin.satsy.id). The key is typed by a human on the login
    // screen and then sent as `X-Admin-Key` on every request, so it is the
    // whole of the authentication — 32 characters is the floor, and the
    // production refinement below refuses to boot without one. Fail closed:
    // an empty key must never mean "no check".
    ADMIN_API_KEY: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().min(32).optional(),
    ),
    /** Still accepted while a rotation is in flight. Remove once it is done. */
    ADMIN_API_KEY_PREVIOUS: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().min(32).optional(),
    ),
    /** Shared only between the web server and the visit ingestion endpoint. */
    VISIT_INGEST_KEY: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().min(32).optional(),
    ),
    /** Browser origins allowed to call `/admin/*`. Comma separated. */
    ADMIN_CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    /** Where the alert job sends. Same bot as the product. */
    ADMIN_ALERT_TELEGRAM_CHAT_ID: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().optional(),
    ),
    ADMIN_AI_DAILY_BUDGET_USD: z.coerce.number().min(0).default(5),

    // Model prices change without a deploy, so they live in config. USD per
    // 1M tokens, plus USD per minute for speech-to-text.
    AI_PRICING: z
      .string()
      .default('{}')
      .transform((value, ctx) => {
        try {
          return JSON.parse(value) as Record<string, unknown>;
        } catch {
          ctx.addIssue({ code: 'custom', message: 'must be valid JSON' });

          return z.NEVER;
        }
      }),
    USD_IDR_RATE: z.coerce.number().positive().default(16_500),
  })
  .superRefine((env, ctx) => {
    if (
      env.VISIT_INGEST_KEY &&
      [env.ADMIN_API_KEY, env.SESSION_SECRET].includes(env.VISIT_INGEST_KEY)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['VISIT_INGEST_KEY'],
        message: 'must differ from admin and session secrets',
      });
    }
    if (env.WHATSAPP_PACE_MIN_MS > env.WHATSAPP_PACE_MAX_MS) {
      ctx.addIssue({
        code: 'custom',
        path: ['WHATSAPP_PACE_MIN_MS'],
        message: 'must not be greater than WHATSAPP_PACE_MAX_MS',
      });
    }
    if (
      Boolean(env.GOOGLE_CALENDAR_CALLBACK_URL) !==
      Boolean(env.GOOGLE_CALENDAR_TOKEN_KEY)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_CALENDAR_CALLBACK_URL'],
        message:
          'GOOGLE_CALENDAR_CALLBACK_URL and GOOGLE_CALENDAR_TOKEN_KEY must be configured together',
      });
    }
    if (env.WAHA_API_KEY && !env.WAHA_HOOK_HMAC_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['WAHA_HOOK_HMAC_KEY'],
        message: 'required when WAHA_API_KEY is set',
      });
    }
    if (env.AGENT_AI_PROVIDER === 'kie') {
      if (!env.KIE_API_KEY) {
        ctx.addIssue({
          code: 'custom',
          path: ['KIE_API_KEY'],
          message: 'required when AGENT_AI_PROVIDER=kie',
        });
      }
      if (!['gpt-5.6-luna', 'gpt-5.6-sol'].includes(env.OPENAI_MODEL_COMPLEX)) {
        ctx.addIssue({
          code: 'custom',
          path: ['OPENAI_MODEL_COMPLEX'],
          message: 'Kie connector supports gpt-5.6-luna and gpt-5.6-sol',
        });
      }
      for (const key of [
        'OPENAI_EFFORT_SIMPLE',
        'OPENAI_EFFORT_COMPLEX',
      ] as const) {
        if (!['low', 'medium', 'high', 'xhigh'].includes(env[key])) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message:
              'Kie supports low, medium, high, or xhigh reasoning effort',
          });
        }
      }
    }
    if (env.NODE_ENV !== 'production') {
      return;
    }

    const required: Record<string, string> = {
      GOOGLE_CLIENT_ID: 'Google is the only way into the product',
      GOOGLE_CLIENT_SECRET: 'Google is the only way into the product',
      GOOGLE_CALLBACK_URL: 'Google is the only way into the product',
      TELEGRAM_BOT_USERNAME: 'without it the Telegram deep link points nowhere',
      TELEGRAM_BOT_TOKEN: 'without it the gateway receives nothing',
      OPENAI_API_KEY: 'without it nothing a user sends can be understood',
      S3_BUCKET: 'without it a voice note has nowhere to be stored',
      ADMIN_API_KEY:
        'the admin guard refuses every request without one, so /admin would be dead weight',
      VISIT_INGEST_KEY:
        'the landing visit recorder needs its own server-to-server key',
    };

    for (const [key, why] of Object.entries(required)) {
      if (!env[key as keyof typeof env]) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `required in production — ${why}`,
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Called by ConfigModule at boot. An invalid env stops the process instead of
 * failing silently on the first request.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);

  if (!result.success) {
    const issues = result.error.issues
      .map(
        (issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`,
      )
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  return result.data;
}
