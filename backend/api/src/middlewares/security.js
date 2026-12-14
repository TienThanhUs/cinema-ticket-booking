import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export function verifyOrigin(allowedOrigins) {
  const allowed = new Set(allowedOrigins.map((o) => o.trim()));

  return (req, _res, next) => {
    const origin = req.headers.origin;
    if (origin && allowed.has(origin)) {
      return next();
    }

    const referer = req.headers.referer;
    if (!origin && referer) {
      try {
        const refererOrigin = new URL(referer).origin;
        if (allowed.has(refererOrigin)) {
          return next();
        }
      } catch {
        // invalid referer falls through to 403
      }
    }

    return next(
      new AppError({
        status: 403,
        code: 'CSRF_ORIGIN_FORBIDDEN',
        title: 'Nguồn yêu cầu không được phép',
        detail: 'Header Origin không hợp lệ cho thao tác dùng cookie.',
      })
    );
  };
}

export function createAuthRateLimiter({
  windowMs = env.AUTH_RATE_LIMIT_WINDOW_MS,
  max = env.AUTH_RATE_LIMIT_MAX,
} = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res
        .status(429)
        .type('application/problem+json')
        .json({
          type: 'https://cinema.local/problems/rate_limited',
          title: 'Quá nhiều yêu cầu',
          status: 429,
          detail: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.',
          code: 'RATE_LIMITED',
          instance: req.originalUrl || req.url,
          requestId: req.id,
        });
    },
  });
}

export function noStore(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('Pragma', 'no-cache');
  return next();
}
