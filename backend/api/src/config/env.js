import { z } from 'zod';
import { serviceFields } from '@cinema/shared/server/env-fields';

const envSchema = z.object({
  ...serviceFields,
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://cinema:cinema_dev_password@localhost:5432/cinema_api'),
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
  BODY_LIMIT: z.string().default('100kb'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  SEAT_HOLD_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(600),
  BOOKING_PAYMENT_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  MAX_SEATS_PER_HOLD: z.coerce.number().int().min(1).max(20).default(8),
  MAX_ACTIVE_HOLDS_PER_USER: z.coerce.number().int().min(1).max(20).default(3),
  MAX_ACTIVE_HOLDS_PER_IP: z.coerce.number().int().min(1).max(20).default(3),
  BOOKING_CANCEL_CUTOFF_MINUTES: z.coerce.number().int().min(0).max(1440).default(60),
  IP_HASH_SECRET: z.string().min(16).default('dev-placeholder-ip-hash-secret'),
  SEAT_HOLD_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
