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
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') {
      return;
    }

    for (const key of [
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'GOOGLE_CALLBACK_URL',
    ] as const) {
      if (!env[key]) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message:
            'required in production — Google is the only way into the product',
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
