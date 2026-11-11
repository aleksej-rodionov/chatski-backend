import 'dotenv/config';

import {z} from 'zod';

// Secrets published in .env.example must never sign production tokens.
const EXAMPLE_JWT_ACCESS_SECRETS = new Set(['local-development-secret-change-me']);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().max(65_535).default(3000),
    LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent']).optional(),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    DATABASE_URL: z
      .url()
      .refine(
        url => url.startsWith('postgresql://') || url.startsWith('postgres://'),
        'DATABASE_URL must use the postgresql:// or postgres:// scheme',
      ),
    JWT_ACCESS_SECRET: z.string().min(32),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
    AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(20),
    MESSAGE_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
    MESSAGE_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(60),
    CONVERSATION_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(600),
    CONVERSATION_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(30),
    EMAIL_VERIFICATION_TOKEN_TTL_HOURS: z.coerce.number().int().positive().default(24),
    PASSWORD_RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(60),
    CLIENT_URL: z.url().default('http://localhost:3000'),
    PASSWORD_RESET_URL: z.url().default('chatskimobile:///reset-password'),
    EMAIL_PROVIDER: z.enum(['local', 'mailgun']).default('local'),
    MAILGUN_API_KEY: z.string().min(1).optional(),
    MAILGUN_DOMAIN: z
      .string()
      .regex(
        /^(?!https?:\/\/)[a-z0-9.-]+$/i,
        'MAILGUN_DOMAIN must be a hostname without http:// or https://',
      )
      .optional(),
    MAILGUN_BASE_URL: z.url().optional(),
  })
  .superRefine((value, context) => {
    if (
      value.NODE_ENV === 'production' &&
      EXAMPLE_JWT_ACCESS_SECRETS.has(value.JWT_ACCESS_SECRET)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'JWT_ACCESS_SECRET must not use the example value in production',
      });
    }

    const passwordResetProtocol = new URL(value.PASSWORD_RESET_URL).protocol;
    if (value.NODE_ENV === 'production' && passwordResetProtocol !== 'https:') {
      context.addIssue({
        code: 'custom',
        path: ['PASSWORD_RESET_URL'],
        message: 'PASSWORD_RESET_URL must use https:// in production for Universal Links/App Links',
      });
    }

    if (value.EMAIL_PROVIDER !== 'mailgun') {
      return;
    }

    for (const key of ['MAILGUN_API_KEY', 'MAILGUN_DOMAIN', 'MAILGUN_BASE_URL'] as const) {
      if (!value[key]) {
        context.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when EMAIL_PROVIDER=mailgun`,
        });
      }
    }
  });

export function parseEnv(source: NodeJS.ProcessEnv) {
  const parsedEnv = envSchema.safeParse(source);

  if (!parsedEnv.success) {
    const details = parsedEnv.error.issues
      .map(issue => `${issue.path.join('.') || 'environment'}: ${issue.message}`)
      .join('\n');

    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  return {
    ...parsedEnv.data,
    LOG_LEVEL: parsedEnv.data.LOG_LEVEL ?? (parsedEnv.data.NODE_ENV === 'test' ? 'silent' : 'info'),
  };
}

export const env = parseEnv(process.env);
