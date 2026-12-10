import { env } from './src/config/env.js';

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
    connection: env.DATABASE_URL,
  },
  test: {
    ...baseConfig,
    connection: process.env.TEST_DATABASE_URL || env.DATABASE_URL.replace(/cinema_notification$/, 'cinema_notification_test'),
  },
  production: {
    ...baseConfig,
    connection: env.DATABASE_URL,
  },
};
