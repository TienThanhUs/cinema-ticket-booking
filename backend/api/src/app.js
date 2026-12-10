import fs from 'node:fs';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { createServiceApp } from '@cinema/shared/server/app';
import { HttpError } from '@cinema/shared/server/http';
import { env } from './config/env.js';
import { db as defaultDb } from './database.js';
import { mountConcessions } from './modules/concessions.js';
import { mountCheckout, mountPaymentWebhook } from './modules/checkout-routes.js';
import { unconfiguredBooking } from './modules/checkout-service.js';

function defaultIdentity(req) {
  if (req.user) return req.user;
  if (req.get('authorization')) throw new HttpError(401, 'Phiên đăng nhập không hợp lệ');
  return null;
}

export function createApp({
  db = defaultDb,
  booking = unconfiguredBooking,
  identity = defaultIdentity,
  installAuth,
  webhookSecret,
  secureCookies = env.SECURE_COOKIES,
  demo = env.PAYMENT_DEMO,
} = {}) {
  return createServiceApp({
    env,
    service: 'api',
    db,
    beforeJson: (app) => mountPaymentWebhook(app, { db, booking, webhookSecret }),
    routes(app, allowedOrigins) {
      const openapi = new URL('../../../docs/openapi.yaml', import.meta.url);
      if (fs.existsSync(openapi)) {
        app.use(
          '/docs',
          swaggerUi.serve,
          swaggerUi.setup(YAML.parse(fs.readFileSync(openapi, 'utf8')))
        );
      }
      app.use(cookieParser());
      installAuth?.(app);
      mountConcessions(app, { db, identity });
      mountCheckout(app, { db, identity, booking, secureCookies, allowedOrigins, demo });
    },
  });
}
