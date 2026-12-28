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
import { HttpError } from '@cinema/shared/server/http';
import { env } from './config/env.js';
import { db as defaultDb } from './database.js';
import { createNotificationClient } from './lib/notificationClient.js';
import { createAuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createCinemasRepository } from './modules/cinemas/cinemas.repository.js';
import {
  createAdminCinemasRouter,
  createPublicCinemasRouter,
} from './modules/cinemas/cinemas.routes.js';
import { createRoomsRepository } from './modules/rooms/rooms.repository.js';
import { createAdminRoomsRouter } from './modules/rooms/rooms.routes.js';
import { createShowtimesRepository } from './modules/showtimes/showtimes.repository.js';
import {
  createAdminShowtimesRouter,
  createPublicShowtimesRouter,
} from './modules/showtimes/showtimes.routes.js';
import { createPricingRepository } from './modules/pricing/pricing.repository.js';
import { createAdminPricingRouter } from './modules/pricing/pricing.routes.js';
import { createAdminBookingsRepository } from './modules/admin-bookings/admin-bookings.repository.js';
import { createAdminBookingsRouter } from './modules/admin-bookings/admin-bookings.routes.js';
import { createAssistantRepository } from './modules/assistant/assistant.repository.js';
import { createAssistantRouter } from './modules/assistant/assistant.routes.js';
import { createGeminiClient } from './modules/assistant/assistant.service.js';
import { mountCheckout, mountPaymentWebhook } from './modules/checkout-routes.js';
import { mountConcessions } from './modules/concessions.js';
import { createReportsRepository } from './modules/reports/reports.repository.js';
import { createReportsRouter } from './modules/reports/reports.routes.js';
import { createMoviesRepository } from './modules/movies/movies.repository.js';
import { createMovieShareRouter } from './modules/movies/movie-share.routes.js';
import {
  createAdminMoviesRouter,
  createPublicGenresRouter,
  createPublicMoviesRouter,
} from './modules/movies/movies.routes.js';
import { createSeatBookingCheckoutAdapter } from './modules/seat-booking/checkout-adapter.js';
import { mountSeatBooking } from './modules/seat-booking/routes.js';
import { createUsersRepository } from './modules/users/users.repository.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { AppError, toProblemDetails } from './utils/errors.js';
import { verifyAccessToken } from './utils/jwt.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-guest-token"]',
      'req.headers["x-api-key"]',
      'req.headers["x-webhook-signature"]',
      'res.headers["set-cookie"]',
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

async function defaultIdentity(req) {
  if (req.user) return req.user;
  const authHeader = req.get('authorization');
  if (!authHeader) return null;
  if (!authHeader.startsWith('Bearer ')) {
    throw new HttpError(401, 'Phiên đăng nhập không hợp lệ');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    return await verifyAccessToken(token);
  } catch {
    throw new HttpError(401, 'Phiên đăng nhập không hợp lệ');
  }
}

export function createApp({
  db = defaultDb,
  booking,
  identity = defaultIdentity,
  installAuth,
  webhookSecret,
  secureCookies = env.SECURE_COOKIES,
  demo = env.PAYMENT_DEMO,
  authRepo = createAuthRepository(db),
  usersRepo = createUsersRepository(db),
  reportsRepo = createReportsRepository(db),
  moviesRepo = createMoviesRepository(db),
  cinemasRepo = createCinemasRepository(db),
  roomsRepo = createRoomsRepository(db),
  showtimesRepo = createShowtimesRepository(db),
  pricingRepo = createPricingRepository(db),
  adminBookingsRepo = createAdminBookingsRepository(db),
  assistantRepo = createAssistantRepository(db),
  geminiClient = createGeminiClient({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }),
  assistantRateLimitMax = 20,
  notify = null,
  notificationClient = createNotificationClient({ sendRequest: notify, logger }),
  dbHealthCheck = async () => {
    await db.raw('SELECT 1');
    return true;
  },
  authRateLimitMax = env.AUTH_RATE_LIMIT_MAX,
  globalRateLimitMax = env.RATE_LIMIT_MAX,
  holdRateLimitMax = env.SEAT_HOLD_RATE_LIMIT_MAX,
  extraRoutes = null,
} = {}) {
  const app = express();
  const allowedOrigins = env.CORS_ORIGINS.split(',').map((o) => o.trim());
  const bookingAdapter =
    booking ??
    createSeatBookingCheckoutAdapter(db, {
      paymentTtlSeconds: env.BOOKING_PAYMENT_TTL_SECONDS,
      bookingCancelCutoffMinutes: env.BOOKING_CANCEL_CUTOFF_MINUTES,
    });

  app.set('trust proxy', env.TRUST_PROXY ?? 1);

  // Middleware order per Agent.md §3.1:
  // helmet -> cors -> compression -> pino-http -> rate-limit -> raw webhook -> body parser -> cookie-parser -> routes -> 404 -> errorHandler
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
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Hold-Token', 'X-Guest-Token'],
      credentials: true,
    })
  );
  app.use(compression());
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => ['/health', '/healthz', '/readyz'].includes(req.url) },
      genReqId: (req, res) => {
        const existing = req.headers['x-request-id'];
        const id =
          typeof existing === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(existing)
            ? existing
            : crypto.randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
    })
  );
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: globalRateLimitMax,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) =>
        req.path.startsWith('/internal/') || ['/health', '/healthz', '/readyz'].includes(req.path),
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

  // Raw-body signed payment webhook must run before express.json()
  mountPaymentWebhook(app, { db, booking: bookingAdapter, webhookSecret });

  app.use(express.json({ limit: env.BODY_LIMIT }));
  app.use(cookieParser());

  // Swagger UI
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const openapiPath = path.resolve(__dirname, '../../../docs/openapi.yaml');
  if (fs.existsSync(openapiPath)) {
    const openapiDoc = YAML.parse(fs.readFileSync(openapiPath, 'utf8'));
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiDoc));
  }

  installAuth?.(app);

  // API v1 routes (Auth, Users, Reports, Concessions, Checkout)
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
  app.use('/api/v1/movies', createPublicMoviesRouter({ moviesRepo }));
  app.use('/api/v1/share/movies', createMovieShareRouter({ moviesRepo }));
  app.use('/api/v1/genres', createPublicGenresRouter({ moviesRepo }));
  app.use('/api/v1/admin/movies', createAdminMoviesRouter({ moviesRepo }));
  app.use('/api/v1/cinemas', createPublicCinemasRouter({ cinemasRepo }));
  app.use('/api/v1/admin/cinemas', createAdminCinemasRouter({ cinemasRepo }));
  app.use('/api/v1/admin/rooms', createAdminRoomsRouter({ roomsRepo }));
  app.use('/api/v1/showtimes', createPublicShowtimesRouter({ showtimesRepo }));
  app.use('/api/v1/admin/showtimes', createAdminShowtimesRouter({ showtimesRepo }));
  app.use('/api/v1/admin/pricing', createAdminPricingRouter({ pricingRepo }));
  app.use('/api/v1/admin/bookings', createAdminBookingsRouter({ adminBookingsRepo }));
  app.use(
    '/api/v1/assistant',
    createAssistantRouter({ assistantRepo, geminiClient, logger, assistantRateLimitMax })
  );

  mountConcessions(app, { db, identity });
  mountCheckout(app, {
    db,
    identity,
    booking: bookingAdapter,
    secureCookies,
    allowedOrigins,
    demo,
  });
  mountSeatBooking(app, { db, env, secureCookies, holdRateLimitMax, allowedOrigins });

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
