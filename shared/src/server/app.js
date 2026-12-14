import { randomUUID } from 'node:crypto';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { HttpError, installReadiness, problem } from './http.js';

export function createServiceApp({ env, service, db, beforeJson, routes }) {
  const app = express();
  const allowedOrigins = env.CORS_ORIGINS.split(',').map((origin) => origin.trim());
  const logger = pino({
    level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
    redact: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-api-key"]',
      'req.headers["x-webhook-signature"]',
      'res.headers["set-cookie"]',
    ],
  });

  app.set('trust proxy', env.TRUST_PROXY);
  app.use(
    helmet(),
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        callback(new HttpError(403, 'Nguồn yêu cầu không hợp lệ'));
      },
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Hold-Token', 'X-Guest-Token'],
      credentials: true,
    }),
    compression(),
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => ['/health', '/healthz', '/readyz'].includes(req.url) },
      genReqId(req, res) {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(incoming)
            ? incoming
            : randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
    })
  );
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      limit: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) =>
        req.path.startsWith('/internal/') || ['/health', '/healthz', '/readyz'].includes(req.path),
      handler: () => {
        throw new HttpError(429, 'Quá nhiều yêu cầu. Vui lòng thử lại sau');
      },
    })
  );
  app.get('/health', (_req, res) => res.json({ status: 'ok', service }));
  installReadiness(app, service, db);
  beforeJson?.(app);
  app.use(express.json({ limit: env.BODY_LIMIT }));
  routes(app, allowedOrigins);
  app.use((_req, _res, next) => next(new HttpError(404, 'Không tìm thấy tài nguyên')));
  app.use(problem);
  return app;
}
