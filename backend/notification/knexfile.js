import { readFileSync } from 'node:fs';
import { env } from './src/config/env.js';

const databaseUrl = env.DATABASE_URL_FILE
  ? readFileSync(env.DATABASE_URL_FILE, 'utf8').trim()
  : env.DATABASE_URL;

const baseConfig = {
  client: 'pg',
  pool: {
    min: 2,
    max: 10,
    afterCreate(conn, done) {
      conn.query('SET statement_timeout = 10000;', (err) => done(err, conn));
    },
  },
  migrations: {
    directory: './migrations',
  },
  seeds: {
    directory: './seeds',
  },
};

export default {
  development: {
    ...baseConfig,
    connection: databaseUrl,
  },
  test: {
    ...baseConfig,
    connection:
      process.env.TEST_DATABASE_URL ||
      databaseUrl.replace(/cinema_notification$/, 'cinema_notification_test'),
  },
  production: {
    ...baseConfig,
    connection: databaseUrl,
  },
};
