import { randomBytes } from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  bookingLookup,
  bookingView,
  checkoutInput,
  contact,
  paymentEvent,
  startPayment,
  uuid,
} from '@cinema/shared';
import { HttpError, validated } from '@cinema/shared/server/http';
import { verifyWebhook } from '@cinema/shared/server/service-auth';
import {
  applyPaymentResult,
  checkoutView,
  createCheckout,
  inspectHold,
  owned,
  startCheckout,
} from './checkout-service.js';

const guestSessionTokenPattern = /^(?:[A-Za-z0-9_-]{32}|[A-Za-z0-9_-]{43})$/;

export function setGuestSession(res, token, { secure = true } = {}) {
  if (!guestSessionTokenPattern.test(token)) {
    throw new HttpError(500, 'Token phiên khách không hợp lệ');
  }
  res.cookie('cinema_guest', token, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/api/v1',
    maxAge: 2 * 60 * 60 * 1000,
  });
  return token;
}

export function getGuestSession(req, res, { create = false, secure = true } = {}) {
  const current = req.cookies?.cinema_guest;
  if (typeof current === 'string' && guestSessionTokenPattern.test(current)) return current;
  if (!create) return undefined;
  return setGuestSession(res, randomBytes(32).toString('base64url'), { secure });
}

export function mountPaymentWebhook(app, { db, booking, webhookSecret }) {
  app.post(
    '/internal/v1/webhooks/payment',
    express.raw({ type: 'application/json', limit: '100kb', inflate: false }),
    async (req, res) => {
      if (
        !verifyWebhook(
          webhookSecret,
          req.get('x-webhook-timestamp'),
          req.get('x-webhook-signature'),
          req.body
        )
      ) {
        throw new HttpError(401, 'Chữ ký webhook không hợp lệ');
      }
      let body;
      try {
        body = JSON.parse(req.body.toString('utf8'));
      } catch {
        throw new HttpError(400, 'Nội dung webhook không hợp lệ');
      }
      await applyPaymentResult(db, booking, validated(paymentEvent, body));
      res.status(204).end();
    }
  );
}

export function mountCheckout(app, { db, identity, booking, secureCookies, allowedOrigins, demo }) {
  const base = '/api/v1/checkouts';
  const privateResponse = (_req, res, next) => {
    res.setHeader('cache-control', 'no-store');
    next();
  };
  const enforceOrigin = (req, _res, next) => {
    if (!allowedOrigins.includes(req.get('origin')))
      throw new HttpError(403, 'Nguồn yêu cầu không hợp lệ');
    next();
  };
  const ownerOf = async (req, res) => {
    const user = await identity(req);
    return user
      ? { userId: user.id, contact: user.contact }
      : { guestToken: getGuestSession(req, res, { secure: secureCookies }) };
  };
  app.use(base, privateResponse);
  app.get('/api/v1/checkout-holds/:id', privateResponse, async (req, res) => {
    const owner = await ownerOf(req, res);
    if (!owner.userId && !owner.guestToken) throw new HttpError(404, 'Không tìm thấy lượt giữ ghế');
    const data = await inspectHold(db, booking, validated(uuid, req.params.id), owner);
    const profile =
      owner.contact && contact.safeParse({ name: owner.contact.name, email: owner.contact.email });
    res.json({ data, contact: profile?.success ? profile.data : null });
  });
  app.post(base, enforceOrigin, async (req, res) => {
    const owner = await ownerOf(req, res);
    if (!owner.userId && !owner.guestToken) throw new HttpError(404, 'Không tìm thấy lượt giữ ghế');
    const row = await createCheckout(
      db,
      booking,
      validated(checkoutInput, req.body),
      owner,
      req.id
    );
    res.status(201).json({ data: checkoutView(row) });
  });
  app.post(base + '/:id/payment', enforceOrigin, async (req, res) => {
    if (!demo) throw new HttpError(503, 'Thanh toán giả lập chưa được bật');
    const { outcome } = validated(startPayment, req.body);
    const row = await startCheckout(
      db,
      booking,
      validated(uuid, req.params.id),
      await ownerOf(req, res),
      outcome
    );
    res.status(row.status === 'pending' ? 202 : 200).json({ data: checkoutView(row) });
  });
  app.get(base + '/:id', async (req, res) => {
    const row = await owned(
      db('checkouts').where('id', validated(uuid, req.params.id)),
      await ownerOf(req, res)
    ).first();
    if (!row) throw new HttpError(404, 'Không tìm thấy phiên đặt vé');
    res.json({ data: checkoutView(row) });
  });
  app.post(
    '/api/v1/bookings/lookup',
    privateResponse,
    rateLimit({
      windowMs: 60_000,
      limit: 10,
      standardHeaders: true,
      legacyHeaders: false,
      handler: () => {
        throw new HttpError(429, 'Bạn đã tra cứu quá nhiều lần. Vui lòng thử lại sau');
      },
    }),
    async (req, res) => {
      const { code } = validated(bookingLookup, req.body);
      const user = await identity(req);
      const guestToken = req.get('x-guest-token') || getGuestSession(req, res);
      const result = await booking.lookup(db, { code, userId: user?.id, guestToken });
      if (!result) throw new HttpError(404, 'Không tìm thấy vé');
      const data = bookingView.parse(result);
      delete data.maskedEmail;
      const email = typeof result.email === 'string' ? result.email : '';
      const at = email.lastIndexOf('@');
      if (at > 0) data.maskedEmail = email[0] + '***' + email.slice(at);
      res.json({ data });
    }
  );
}
