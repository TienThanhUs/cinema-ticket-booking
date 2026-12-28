import { z } from 'zod';
import { serviceFields } from '@cinema/shared/server/env-fields';

const optionalSmtpCredential = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().trim().min(1).optional()
);

export const envSchema = z
  .object({
    ...serviceFields,
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4002),
    DATABASE_URL: z
      .string()
      .min(1)
      .default('postgresql://cinema:cinema_dev_password@localhost:5432/cinema_notification'),
    CORS_ORIGINS: z
      .string()
      .min(1)
      .refine((val) => !val.split(',').some((o) => o.trim() === '*'), {
        message: 'CORS_ORIGINS must not contain "*" when credentials are enabled',
      })
      .default('http://localhost:5173'),
    BODY_LIMIT: z.string().default('100kb'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    RESEND_API_KEY: optionalSmtpCredential,
    RESEND_FROM: z.preprocess((v) => (v === '' ? undefined : v), z.email().optional()),
    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    SMTP_FROM: z.email().default('ve@cinema.local'),
    SMTP_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    SMTP_USER: optionalSmtpCredential,
    SMTP_PASSWORD: optionalSmtpCredential,
    NOTIFICATION_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
  })
  .superRefine((config, context) => {
    if (Boolean(config.RESEND_API_KEY) !== Boolean(config.RESEND_FROM)) {
      context.addIssue({
        code: 'custom',
        path: ['RESEND_FROM'],
        message: 'RESEND_API_KEY and RESEND_FROM must be configured together',
      });
    }
    if (Boolean(config.SMTP_USER) !== Boolean(config.SMTP_PASSWORD)) {
      context.addIssue({
        code: 'custom',
        path: ['SMTP_PASSWORD'],
        message: 'SMTP_USER and SMTP_PASSWORD must be configured together',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
