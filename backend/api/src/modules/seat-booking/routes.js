import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  bookingHistoryDto,
  bookingHistoryQuery,
  cancelBookingInput,
  checkinInput,
  checkinResultDto,
  createBookingInput,
  createSeatHoldInput,
} from '@cinema/shared';
import { HttpError, validated } from '@cinema/shared/server/http';
import { extractOptionalUser, hashClientIp } from '../../middlewares/seatBookingAuth.js';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize, scopeToCinema } from '../../middlewares/authorize.js';
import { requireServiceApiKey } from '../../middlewares/serviceAuth.js';
import { getGuestSession, setGuestSession } from '../checkout-routes.js';
import {
  cancelBooking,
  confirmPayment,
  createBooking,
  createSeatHold,
  getBookingById,
  getBookingHistory,
  getSeatMap,
  releaseSeatHold,
} from './service.js';
import { checkInBooking } from './checkin.js';

const showtimeParamSchema = z.object({ showtimeId: z.uuid('showtimeId không hợp lệ') });
const holdParamSchema = z.object({ holdId: z.uuid('holdId không hợp lệ') });
const bookingParamSchema = z.object({ id: z.uuid('bookingId không hợp lệ') });

export function mountSeatBooking(
  app,
  {
    db,
    env,
    serviceAuthMiddleware,
    secureCookies = env.SECURE_COOKIES,
    holdRateLimitMax = env.SEAT_HOLD_RATE_LIMIT_MAX,
    allowedOrigins = [],
  }
) {
  const config = {
    seatHoldTtlSeconds: env.SEAT_HOLD_TTL_SECONDS,
    bookingPaymentTtlSeconds: env.BOOKING_PAYMENT_TTL_SECONDS,
    maxSeatsPerHold: env.MAX_SEATS_PER_HOLD,
    maxActiveHoldsPerUser: env.MAX_ACTIVE_HOLDS_PER_USER,
    maxActiveHoldsPerIp: env.MAX_ACTIVE_HOLDS_PER_IP,
    bookingCancelCutoffMinutes: env.BOOKING_CANCEL_CUTOFF_MINUTES,
  };

  const optionalUser = extractOptionalUser(env.JWT_SECRET);
  const serviceAuth = serviceAuthMiddleware ?? requireServiceApiKey(env.SERVICE_API_KEY);

  const holdLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: holdRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, 'Quá nhiều yêu cầu giữ ghế. Vui lòng thử lại sau');
    },
  });

  const checkinLimiter = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.post(
    '/api/v1/checkins',
    checkinLimiter,
    authenticate,
    authorize('admin', 'manager', 'staff'),
    scopeToCinema(),
    async (req, res, next) => {
      try {
        const { bookingCode } = validated(checkinInput, req.body);
        const data = checkinResultDto.parse(
          await checkInBooking(db, { code: bookingCode, staff: req.user })
        );
        res.setHeader('Cache-Control', 'no-store');
        return res.status(201).json({ data });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.get('/api/v1/showtimes/:showtimeId/seats', async (req, res, next) => {
    try {
      const { showtimeId } = validated(showtimeParamSchema, req.params);
      const data = await getSeatMap(db, showtimeId, config);
      return res.status(200).json({ data });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/v1/seat-holds', holdLimiter, optionalUser, async (req, res, next) => {
    try {
      const body = validated(createSeatHoldInput, req.body);
      const replaceHoldToken = req.get('x-hold-token') || undefined;
      const clientIpHash = hashClientIp(req.ip, env.IP_HASH_SECRET);
      const data = await createSeatHold(db, {
        showtimeId: body.showtimeId,
        seatIds: body.seatIds,
        userId: req.seatBookingUser?.id ?? null,
        clientIpHash,
        replaceHoldToken,
        config,
      });
      if (!req.seatBookingUser) setGuestSession(res, data.holdToken, { secure: secureCookies });
      return res.status(201).json({ data });
    } catch (err) {
      return next(err);
    }
  });

  app.delete('/api/v1/seat-holds/:holdId', holdLimiter, optionalUser, async (req, res, next) => {
    try {
      const { holdId } = validated(holdParamSchema, req.params);
      const holdToken = req.get('x-hold-token') || undefined;
      const data = await releaseSeatHold(db, {
        holdId,
        userId: req.seatBookingUser?.id ?? null,
        holdToken,
      });
      return res.status(200).json({ data });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/v1/bookings', optionalUser, async (req, res, next) => {
    try {
      const body = validated(createBookingInput, req.body);
      const holdToken = req.get('x-hold-token') || undefined;
      const data = await createBooking(db, {
        holdId: body.holdId,
        userId: req.seatBookingUser?.id ?? null,
        holdToken,
        customerName: body.customerName,
        customerEmail: body.customerEmail,
        customerPhone: body.customerPhone,
        config,
      });
      return res.status(201).json({ data });
    } catch (err) {
      return next(err);
    }
  });

  app.get(
    '/api/v1/bookings/me',
    authenticate,
    authorize('customer'),
    async (req, res, next) => {
      try {
        const { page, pageSize } = validated(bookingHistoryQuery, req.query);
        const result = await getBookingHistory(db, { userId: req.user.id, page, pageSize });
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json(bookingHistoryDto.parse(result));
      } catch (err) {
        return next(err);
      }
    }
  );

  app.get('/api/v1/bookings/:id', optionalUser, async (req, res, next) => {
    try {
      const { id } = validated(bookingParamSchema, req.params);
      const guestToken = req.get('x-guest-token') || undefined;
      const data = await getBookingById(db, {
        bookingId: id,
        userId: req.seatBookingUser?.id ?? null,
        guestToken,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ data });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/v1/bookings/:id/cancel', optionalUser, async (req, res, next) => {
    try {
      const { id } = validated(bookingParamSchema, req.params);
      const body = validated(cancelBookingInput, req.body ?? {});
      const userId = req.seatBookingUser?.id ?? null;
      const headerToken = req.get('x-guest-token');
      const sessionToken = headerToken ? undefined : getGuestSession(req, res);
      const trustedOrigin = allowedOrigins.includes(req.get('origin'));
      if (sessionToken && !trustedOrigin && !userId) {
        throw new HttpError(403, 'Nguồn yêu cầu không hợp lệ');
      }
      const data = await cancelBooking(db, {
        bookingId: id,
        userId,
        guestToken: headerToken || (trustedOrigin ? sessionToken : undefined),
        reason: body.reason,
        config,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ data });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/v1/internal/bookings/:id/confirm-payment', serviceAuth, async (req, res, next) => {
    try {
      const { id } = validated(bookingParamSchema, req.params);
      const data = await confirmPayment(db, { bookingId: id, logger: req.log });
      return res.status(200).json({ data });
    } catch (err) {
      return next(err);
    }
  });
}
