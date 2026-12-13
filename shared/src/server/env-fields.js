import { z } from 'zod';

export const serviceFields = {
  DATABASE_URL_FILE: z.string().optional(),
  SERVICE_CONFIG_FILE: z.string().optional(),
  SERVICE_ED25519_KEY: z.string().optional(),
  PAYMENT_API_KEY: z.string().min(32).optional(),
  NOTIFICATION_API_KEY: z.string().min(32).optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().min(32).optional(),
  PAYMENT_DEMO: z.stringbool().default(false),
  PAYMENT_URL: z.url().default('http://localhost:4001'),
  NOTIFICATION_URL: z.url().default('http://localhost:4002'),
  API_URL: z.url().default('http://localhost:4000'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  SECURE_COOKIES: z.stringbool().default(true),
  INTEGRATION_MODULE: z.string().optional(),
};
