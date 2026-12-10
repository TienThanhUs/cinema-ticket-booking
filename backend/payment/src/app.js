import { createServiceApp } from '@cinema/shared/server/app';
import { env } from './config/env.js';
import { db as defaultDb } from './database.js';
import { mountPayments } from './payments.js';

export function createApp({ db = defaultDb, key, publicKey, demo = env.PAYMENT_DEMO } = {}) {
  return createServiceApp({
    env,
    service: 'payment',
    db,
    routes: (app) => mountPayments(app, { db, key, publicKey, demo }),
  });
}
