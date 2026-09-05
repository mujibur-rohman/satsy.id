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

    // Builds the `https://t.me/<bot>?start=lnk_...` deep link of F01 §4.6.
    TELEGRAM_BOT_USERNAME: z.string().optional(),

    // The pool number a user sends their code to (F01 §4.8). One number for
    // now; F12 replaces this with assignment out of a health-aware pool.
    WHATSAPP_POOL_NUMBER: z.string().optional(),

    // From @BotFather. Without it the gateway starts and stays idle rather
    // than crash-looping.
    TELEGRAM_BOT_TOKEN: z.string().optional(),

    // Holds the delayed reminder jobs. A lost job is a reminder that never
    // fires, so this is not a cache.
    REDIS_URL: z.string().url(),

    // Optional in development so everything else runs without a key; the
    // agent answers that it is unavailable rather than the process refusing
    // to start.
    OPENAI_API_KEY: z.string().optional(),
    // Model ids live in config, not in code: 04-desain-ai-agent.md §1 leaves
    // the routing choice open pending a quality test of Terra, and that is a
    // business decision that should not need a deploy.
    OPENAI_MODEL_SIMPLE: z.string().default('gpt-4o-mini'),
    OPENAI_MODEL_COMPLEX: z.string().default('gpt-5.6-sol'),
    OPENAI_MAX_OUTPUT_TOKENS: z.coerce
      .number()
      .int()
      .min(256)
      .max(32_000)
      .default(4096),
    // Shortened to the width of memories.embedding. Changing that width is a
    // migration, so the dimension count itself is not configurable.
    OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-large'),
  })
  .superRefine((env, ctx) => {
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
