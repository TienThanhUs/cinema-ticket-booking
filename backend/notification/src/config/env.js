import { z } from 'zod';

const envSchema = z.object({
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
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters')
    .default('dev-placeholder-jwt-secret-at-least-32-bytes-long'),
  SERVICE_API_KEY: z.string().min(16).default('dev-placeholder-service-api-key'),
  WEBHOOK_SECRET: z.string().min(16).default('dev-placeholder-webhook-secret'),
  BODY_LIMIT: z.string().default('1mb'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
