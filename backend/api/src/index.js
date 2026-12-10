import { createApp, logger } from './app.js';
import { env } from './config/env.js';
import { db } from './db/knex.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'api service listening');
});

function shutdown(signal) {
  logger.info({ signal }, 'Shutting down api service');
  server.close(async (closeErr) => {
    if (closeErr) {
      logger.error({ err: closeErr }, 'Error closing HTTP server');
    }
    try {
      await db.destroy();
      logger.info('Database pool closed');
      process.exit(closeErr ? 1 : 0);
    } catch (dbErr) {
      logger.error({ err: dbErr }, 'Error closing database pool');
      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
