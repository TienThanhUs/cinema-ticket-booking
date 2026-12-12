import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pino from 'pino';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { env } from './config/env.js';
import { checkDbHealth } from './db/knex.js';
import { createNotificationClient } from './lib/notificationClient.js';
import { createAuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createReportsRepository } from './modules/reports/reports.repository.js';
import { createReportsRouter } from './modules/reports/reports.routes.js';
import { createUsersRepository } from './modules/users/users.repository.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { AppError, toProblemDetails } from './utils/errors.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.currentPassword',
      '*.newPassword',
      '*.token',
      '*.refreshToken',
      '*.apiKey',
    ],
    censor: '[REDACTED]',
  },
});

export function createApp({
  authRepo = createAuthRepository(),
  usersRepo = createUsersRepository(),
  reportsRepo = createReportsRepository(),
  notificationClient = createNotificationClient({ logger }),
  dbHealthCheck = checkDbHealth,
  authRateLimitMax = env.AUTH_RATE_LIMIT_MAX,
  globalRateLimitMax = env.RATE_LIMIT_MAX,
  extraRoutes = null,
} = {}) {
  const app = express();
  const allowedOrigins = env.CORS_ORIGINS.split(',').map((o) => o.trim());

  app.set('trust proxy', 1);

  // Middleware order per Agent.md §3.1:
  // helmet -> cors -> compression -> pino-http -> body parser -> cookie-parser -> rate-limit -> routes -> 404 -> errorHandler
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(
          new AppError({
            status: 403,
            code: 'CORS_FORBIDDEN',
            title: 'Nguồn CORS không được phép',
            detail: 'Origin không nằm trong danh sách được phép.',
          })
        );
      },
      credentials: true,
    })
  );
  app.use(compression());
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const existing = req.headers['x-request-id'];
        const id =
          typeof existing === 'string' && existing.trim() ? existing.trim() : crypto.randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
    })
  );
  app.use(express.json({ limit: env.BODY_LIMIT }));
  app.use(cookieParser());
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: globalRateLimitMax,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  // Health checks
  app.get('/health', (_req, res) => {
    return res.status(200).json({ status: 'ok', service: 'api' });
  });
  app.get('/healthz', (_req, res) => {
    return res.status(200).json({ status: 'ok', service: 'api' });
  });
  app.get('/readyz', async (_req, res, next) => {
    try {
      await dbHealthCheck();
      return res.status(200).json({ status: 'ready', service: 'api' });
    } catch {
      return next(
        new AppError({
          status: 503,
          code: 'DATABASE_UNAVAILABLE',
          title: 'Dịch vụ chưa sẵn sàng',
          detail: 'Không thể kết nối cơ sở dữ liệu.',
        })
      );
    }
  });

  // Swagger UI
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const openapiPath = path.resolve(__dirname, '../../../docs/openapi.yaml');
  if (fs.existsSync(openapiPath)) {
    const openapiDoc = YAML.parse(fs.readFileSync(openapiPath, 'utf8'));
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiDoc));
  }

  // API v1 routes
  app.use(
    '/api/v1/auth',
    createAuthRouter({
      authRepo,
      notificationClient,
      allowedOrigins,
      authRateLimitMax,
    })
  );
  app.use('/api/v1/users', createUsersRouter({ usersRepo }));
  app.use('/api/v1/reports', createReportsRouter({ reportsRepo }));

  if (typeof extraRoutes === 'function') {
    extraRoutes(app);
  }

  // 404 handler (RFC 9457)
  app.use((req, res) => {
    const problem = toProblemDetails(
      new AppError({
        status: 404,
        code: 'NOT_FOUND',
        title: 'Không tìm thấy tài nguyên',
        detail: `Đường dẫn ${req.method} ${req.originalUrl} không tồn tại.`,
      }),
      req
    );
    return res.status(404).type('application/problem+json').json(problem);
  });

  // Centralized error handler (RFC 9457)
  app.use((err, req, res, _next) => {
    const problem = toProblemDetails(err, req);
    if (req.log) {
      if (problem.status >= 500) {
        req.log.error({ err, reqId: req.id }, 'Unhandled server error');
      } else {
        req.log.warn({ code: problem.code, status: problem.status, reqId: req.id }, problem.title);
      }
    }
    return res.status(problem.status).type('application/problem+json').json(problem);
  });

  return app;
}
