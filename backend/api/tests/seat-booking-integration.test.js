import { randomUUID } from 'node:crypto';
import knex from 'knex';
import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { webhookSignature } from '@cinema/shared/server/service-auth';
import knexConfig from '../knexfile.js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { hashToken } from '../src/middlewares/seatBookingAuth.js';
import { cleanupExpiredRecords, listBookingsByUser } from '../src/modules/seat-booking/repository.js';
import { signAccessToken } from '../src/utils/jwt.js';

const testDbUrl = process.env.API_TEST_DATABASE_URL;
const describeDb = testDbUrl ? describe : describe.skip;

const SHOWTIME_ID = '11111111-1111-4111-8111-111111111101';
const HISTORY_USER_ID = 'history-user-a';
const OTHER_HISTORY_USER_ID = 'history-user-b';
const HISTORY_BOOKING_IDS = [
  '20000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003',
];

async function insertHistoryBookings(db) {
  const earlier = new Date('2026-12-19T10:00:00Z');
  const later = new Date('2026-12-20T10:00:00Z');
  const fixtures = [
    { id: HISTORY_BOOKING_IDS[0], user_id: HISTORY_USER_ID, created_at: earlier },
    { id: HISTORY_BOOKING_IDS[1], user_id: HISTORY_USER_ID, created_at: later },
    { id: HISTORY_BOOKING_IDS[2], user_id: HISTORY_USER_ID, created_at: later },
    { id: randomUUID(), user_id: OTHER_HISTORY_USER_ID, created_at: later },
    { id: randomUUID(), user_id: null, created_at: later, guest_token_hash: 'a'.repeat(64) },
  ];

  await db('bookings').insert(
    fixtures.map((fixture) => ({
      booking_code: fixture.id.replaceAll('-', ''),
      showtime_id: SHOWTIME_ID,
      status: 'paid',
      total_amount: 120_000,
      customer_name: 'History Test',
      customer_email: 'history@example.com',
      customer_phone: '0901234567',
      expires_at: later,
      ...fixture,
    }))
  );
}

async function signUserJwt(sub, ttlSeconds = 900) {
  return signAccessToken(
    { id: sub, role: 'customer', email: `${sub}@example.com` },
    { ttlSeconds }
  );
}

describeDb('seat-booking integration & concurrency (PostgreSQL)', () => {
  let db;
  let app;
  let seatsByCode;

  beforeAll(async () => {
    db = knex({ ...knexConfig.test, connection: testDbUrl });
    await db.migrate.latest();
    await db.seed.run();
    app = createApp({ db, holdRateLimitMax: 200 });
  });

  afterAll(async () => {
    if (db) {
      await db.destroy();
    }
  });

  beforeEach(async () => {
    const ourHoldIds = db('seat_holds').select('id');
    const ourCheckoutIds = db('checkouts').whereIn('hold_id', ourHoldIds).select('id');
    await db('payment_webhook_events').whereIn('checkout_id', ourCheckoutIds).del();
    await db('checkouts').whereIn('hold_id', ourHoldIds).del();
    await db('booking_seats').del();
    await db('bookings').del();
    await db('seat_hold_items').del();
    await db('seat_holds').del();
    await db('showtimes')
      .where('id', SHOWTIME_ID)
      .update({ starts_at: new Date(Date.now() + 24 * 60 * 60 * 1000), status: 'on_sale' });

    const seats = await db('showtime_seats').where('showtime_id', SHOWTIME_ID).select('*');
    seatsByCode = new Map(seats.map((s) => [s.seat_code, s]));
  });

  it('paginates only the owner bookings with deterministic ordering and a matching total', async () => {
    await insertHistoryBookings(db);

    const firstPage = await listBookingsByUser(db, {
      userId: HISTORY_USER_ID,
      page: 1,
      pageSize: 2,
    });
    expect(firstPage.total).toBe(3);
    expect(firstPage.rows.map(({ id }) => id)).toEqual([
      HISTORY_BOOKING_IDS[2],
      HISTORY_BOOKING_IDS[1],
    ]);
    expect(firstPage.rows[0]).toMatchObject({
      showtime_id: SHOWTIME_ID,
      movie_title: expect.any(String),
      cinema_name: expect.any(String),
      screen_name: expect.any(String),
      starts_at: expect.any(Date),
    });

    const secondPage = await listBookingsByUser(db, {
      userId: HISTORY_USER_ID,
      page: 2,
      pageSize: 2,
    });
    expect(secondPage.total).toBe(3);
    expect(secondPage.rows.map(({ id }) => id)).toEqual([HISTORY_BOOKING_IDS[0]]);

    const pastEnd = await listBookingsByUser(db, { userId: HISTORY_USER_ID, page: 3, pageSize: 2 });
    expect(pastEnd).toEqual({ rows: [], total: 3 });
  });

  it('returns an empty history for a user without bookings and rejects a missing owner', async () => {
    await insertHistoryBookings(db);

    const result = await listBookingsByUser(db, { userId: 'new-customer', page: 1, pageSize: 20 });
    expect(result).toEqual({ rows: [], total: 0 });
    await expect(listBookingsByUser(db, { userId: null, page: 1, pageSize: 20 })).rejects.toThrow(
      'A booking owner is required'
    );
  });

  it('returns seat map under 100ms and handles 404/422', async () => {
    const start = performance.now();
    const res = await request(app).get(`/api/v1/showtimes/${SHOWTIME_ID}/seats`);
    const elapsedMs = performance.now() - start;

    expect(res.status).toBe(200);
    expect(res.body.data.seats.length).toBe(78);
    expect(elapsedMs).toBeLessThan(100);

    const notFound = await request(app).get(`/api/v1/showtimes/${randomUUID()}/seats`);
    expect(notFound.status).toBe(404);

    const invalid = await request(app).get('/api/v1/showtimes/not-a-uuid/seats');
    expect(invalid.status).toBe(422);
  });

  it('holds seats, enforces rules (gap/couple), replaces hold via X-Hold-Token, and releases', async () => {
    const a1 = seatsByCode.get('A1').id;
    const a2 = seatsByCode.get('A2').id;
    const a3 = seatsByCode.get('A3').id;
    const h1 = seatsByCode.get('H1').id;

    // Single-seat gap -> 422
    const gapRes = await request(app)
      .post('/api/v1/seat-holds')
      .send({ showtimeId: SHOWTIME_ID, seatIds: [a2] });
    expect(gapRes.status).toBe(422);

    // Couple seat single -> 422
    const coupleRes = await request(app)
      .post('/api/v1/seat-holds')
      .send({ showtimeId: SHOWTIME_ID, seatIds: [h1] });
    expect(coupleRes.status).toBe(422);

    // Valid hold -> 201
    const hold1 = await request(app)
      .post('/api/v1/seat-holds')
      .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] });
    expect(hold1.status).toBe(201);
    const { holdId, holdToken } = hold1.body.data;
    expect(holdToken).toBeTruthy();

    // Seat change with X-Hold-Token: replaces hold1 and allows holding [a2, a3] -> 201
    const hold2 = await request(app)
      .post('/api/v1/seat-holds')
      .set('x-hold-token', holdToken)
      .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2, a3] });
    expect(hold2.status).toBe(201);
    expect(hold2.body.data.holdId).not.toBe(holdId);

    // Old hold is released
    const oldHoldRow = await db('seat_holds').where('id', holdId).first();
    expect(oldHoldRow.status).toBe('released');

    // Wrong token cannot release new hold -> 404
    const badRelease = await request(app)
      .delete(`/api/v1/seat-holds/${hold2.body.data.holdId}`)
      .set('x-hold-token', 'wrong-token');
    expect(badRelease.status).toBe(404);

    // Valid release -> 200
    const goodRelease = await request(app)
      .delete(`/api/v1/seat-holds/${hold2.body.data.holdId}`)
      .set('x-hold-token', hold2.body.data.holdToken);
    expect(goodRelease.status).toBe(200);
  });

  it('enforces active hold limits per IP and expires stale holds inside transaction', async () => {
    const pairs = [
      ['A1', 'A2'],
      ['B1', 'B2'],
      ['C1', 'C2'],
      ['D1', 'D2'],
    ];

    const createdHolds = [];
    for (let i = 0; i < env.MAX_ACTIVE_HOLDS_PER_IP; i += 1) {
      const res = await request(app)
        .post('/api/v1/seat-holds')
        .send({
          showtimeId: SHOWTIME_ID,
          seatIds: pairs[i].map((c) => seatsByCode.get(c).id),
        });
      expect(res.status).toBe(201);
      createdHolds.push(res.body.data);
    }

    // Exceeds MAX_ACTIVE_HOLDS_PER_IP -> 429
    const overLimit = await request(app)
      .post('/api/v1/seat-holds')
      .send({
        showtimeId: SHOWTIME_ID,
        seatIds: pairs[3].map((c) => seatsByCode.get(c).id),
      });
    expect(overLimit.status).toBe(429);

    // Simulate hold[0] expired in DB without running cleanup job
    await db('seat_holds')
      .where('id', createdHolds[0].holdId)
      .update({ expires_at: new Date(Date.now() - 5000) });

    // Another user (different IP via X-Forwarded-For or JWT user) can immediately hold A1, A2
    const userJwt = await signUserJwt('user-123');
    const takeover = await request(app)
      .post('/api/v1/seat-holds')
      .set('authorization', `Bearer ${userJwt}`)
      .send({
        showtimeId: SHOWTIME_ID,
        seatIds: pairs[0].map((c) => seatsByCode.get(c).id),
      });
    expect(takeover.status).toBe(201);
  });

  it('creates booking, enforces IDOR 404 & JWT security, confirms payment idempotently, and cancels', async () => {
    const a1 = seatsByCode.get('A1').id;
    const a2 = seatsByCode.get('A2').id;

    const holdRes = await request(app)
      .post('/api/v1/seat-holds')
      .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] });
    expect(holdRes.status).toBe(201);
    const { holdId, holdToken } = holdRes.body.data;

    // Invalid phone -> 422
    const badBooking = await request(app)
      .post('/api/v1/bookings')
      .set('x-hold-token', holdToken)
      .send({
        holdId,
        customerName: 'Nguyễn Văn A',
        customerEmail: 'a@example.com',
        customerPhone: '123',
      });
    expect(badBooking.status).toBe(422);

    // Create booking -> 201
    const bookingRes = await request(app)
      .post('/api/v1/bookings')
      .set('x-hold-token', holdToken)
      .send({
        holdId,
        customerName: 'Nguyễn Văn A',
        customerEmail: 'a@example.com',
        customerPhone: '0901234567',
      });
    expect(bookingRes.status).toBe(201);
    const { id: bookingId, bookingCode, guestToken } = bookingRes.body.data;
    expect(bookingCode).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(guestToken).toBeTruthy();

    // Missing auth -> 401
    const noAuth = await request(app).get(`/api/v1/bookings/${bookingId}`);
    expect(noAuth.status).toBe(401);

    // alg: none JWT -> 401
    const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const algNonePayload = Buffer.from(
      JSON.stringify({
        sub: 'attacker',
        role: 'customer',
        iss: env.JWT_ISSUER,
        aud: env.JWT_AUDIENCE,
        exp: Math.floor(Date.now() / 1000) + 600,
      })
    ).toString('base64url');
    const algNoneRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('authorization', `Bearer ${algNoneHeader}.${algNonePayload}.`);
    expect(algNoneRes.status).toBe(401);

    // Invalid signature JWT -> 401
    const wrongSigJwt = await new SignJWT({ role: 'customer' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject('attacker')
      .setIssuer(env.JWT_ISSUER)
      .setAudience(env.JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode('wrong-secret-key-at-least-32-bytes-long'));
    const wrongSigRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('authorization', `Bearer ${wrongSigJwt}`);
    expect(wrongSigRes.status).toBe(401);

    // Expired JWT -> 401
    const expiredJwt = await signUserJwt('expired-user', -60);
    const expiredJwtRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('authorization', `Bearer ${expiredJwt}`);
    expect(expiredJwtRes.status).toBe(401);

    // Wrong guest token -> 404 (anti-IDOR)
    const otherGuest = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('x-guest-token', 'wrong-guest-token');
    expect(otherGuest.status).toBe(404);

    // Owner read -> 200 with Cache-Control: no-store
    const ownerGet = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('x-guest-token', guestToken);
    expect(ownerGet.status).toBe(200);
    expect(ownerGet.headers['cache-control']).toBe('no-store');

    // Internal confirm-payment without key -> 401
    const unauthConfirm = await request(app).post(`/api/v1/internal/bookings/${bookingId}/confirm-payment`);
    expect(unauthConfirm.status).toBe(401);

    // Internal confirm-payment -> 200
    const confirm1 = await request(app)
      .post(`/api/v1/internal/bookings/${bookingId}/confirm-payment`)
      .set('x-service-api-key', env.SERVICE_API_KEY);
    expect(confirm1.status).toBe(200);
    expect(confirm1.body.data.status).toBe('paid');

    // Idempotent second call -> 200 with same paidAt
    const confirm2 = await request(app)
      .post(`/api/v1/internal/bookings/${bookingId}/confirm-payment`)
      .set('x-service-api-key', env.SERVICE_API_KEY);
    expect(confirm2.status).toBe(200);
    expect(confirm2.body.data.paidAt).toBe(confirm1.body.data.paidAt);

    // Cancel within cutoff -> 409
    await db('showtimes')
      .where('id', SHOWTIME_ID)
      .update({ starts_at: new Date(Date.now() + 10 * 60 * 1000) });
    const tooLateCancel = await request(app)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('x-guest-token', guestToken)
      .send({ reason: 'Đổi lịch' });
    expect(tooLateCancel.status).toBe(409);

    // Cancel before cutoff -> 200 & seats released
    await db('showtimes')
      .where('id', SHOWTIME_ID)
      .update({ starts_at: new Date(Date.now() + 24 * 60 * 60 * 1000) });
    const cancelOk = await request(app)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('x-guest-token', guestToken)
      .send({ reason: 'Đổi lịch' });
    expect(cancelOk.status).toBe(200);
    expect(cancelOk.body.data.status).toBe('cancelled');

    // Confirm payment on cancelled booking -> 409
    const confirmCancelled = await request(app)
      .post(`/api/v1/internal/bookings/${bookingId}/confirm-payment`)
      .set('x-service-api-key', env.SERVICE_API_KEY);
    expect(confirmCancelled.status).toBe(409);
  });

  describe('concurrency scenarios', () => {
    it('1. hold vs hold: only one concurrent hold succeeds for the same seat', async () => {
      const a1 = seatsByCode.get('A1').id;
      const a2 = seatsByCode.get('A2').id;
      const tokens = await Promise.all(
        Array.from({ length: 5 }, (_, i) => signUserJwt(`concurrent-user-${i}`))
      );

      const responses = await Promise.all(
        tokens.map((jwt) =>
          request(app)
            .post('/api/v1/seat-holds')
            .set('authorization', `Bearer ${jwt}`)
            .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] })
        )
      );

      const statuses = responses.map((r) => r.status).sort();
      expect(statuses.filter((s) => s === 201)).toHaveLength(1);
      expect(statuses.filter((s) => s === 409)).toHaveLength(4);
    });

    it('2. hold vs booking: booking from valid hold succeeds while competing hold fails cleanly', async () => {
      const a1 = seatsByCode.get('A1').id;
      const a2 = seatsByCode.get('A2').id;
      const ownerJwt = await signUserJwt('owner-user');
      const rivalJwt = await signUserJwt('rival-user');

      const holdRes = await request(app)
        .post('/api/v1/seat-holds')
        .set('authorization', `Bearer ${ownerJwt}`)
        .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] });
      expect(holdRes.status).toBe(201);

      const [bookRes, rivalHoldRes] = await Promise.all([
        request(app)
          .post('/api/v1/bookings')
          .set('authorization', `Bearer ${ownerJwt}`)
          .send({
            holdId: holdRes.body.data.holdId,
            customerName: 'Owner',
            customerEmail: 'owner@example.com',
            customerPhone: '0901234567',
          }),
        request(app)
          .post('/api/v1/seat-holds')
          .set('authorization', `Bearer ${rivalJwt}`)
          .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] }),
      ]);

      expect(bookRes.status).toBe(201);
      expect(rivalHoldRes.status).toBe(409);
    });

    it('3. confirm-payment vs expiration cleanup: never leaves inconsistent paid + released state', async () => {
      const a1 = seatsByCode.get('A1').id;
      const a2 = seatsByCode.get('A2').id;
      const holdRes = await request(app)
        .post('/api/v1/seat-holds')
        .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] });
      const bookRes = await request(app)
        .post('/api/v1/bookings')
        .set('x-hold-token', holdRes.body.data.holdToken)
        .send({
          holdId: holdRes.body.data.holdId,
          customerName: 'Guest',
          customerEmail: 'guest@example.com',
          customerPhone: '0901234567',
        });
      const bookingId = bookRes.body.data.id;

      // Force booking right past expires_at
      await db('bookings')
        .where('id', bookingId)
        .update({ expires_at: new Date(Date.now() - 1000) });

      const [confirmRes] = await Promise.all([
        request(app)
          .post(`/api/v1/internal/bookings/${bookingId}/confirm-payment`)
          .set('x-service-api-key', env.SERVICE_API_KEY),
        cleanupExpiredRecords(db),
      ]);

      expect(confirmRes.status).toBe(409);
      const finalBooking = await db('bookings').where('id', bookingId).first();
      expect(finalBooking.status).toBe('expired');
      const activeSeats = await db('booking_seats')
        .where('booking_id', bookingId)
        .where('is_active', true);
      expect(activeSeats).toHaveLength(0);
    });

    it('4. cancel vs new hold on same seat: consistent locking without partial overlap', async () => {
      const a1 = seatsByCode.get('A1').id;
      const a2 = seatsByCode.get('A2').id;
      const holdRes = await request(app)
        .post('/api/v1/seat-holds')
        .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] });
      const bookRes = await request(app)
        .post('/api/v1/bookings')
        .set('x-hold-token', holdRes.body.data.holdToken)
        .send({
          holdId: holdRes.body.data.holdId,
          customerName: 'Guest',
          customerEmail: 'guest@example.com',
          customerPhone: '0901234567',
        });
      const { id: bookingId, guestToken } = bookRes.body.data;
      const rivalJwt = await signUserJwt('rival-after-cancel');

      const [cancelRes, newHoldRes] = await Promise.all([
        request(app)
          .post(`/api/v1/bookings/${bookingId}/cancel`)
          .set('x-guest-token', guestToken)
          .send({}),
        request(app)
          .post('/api/v1/seat-holds')
          .set('authorization', `Bearer ${rivalJwt}`)
          .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] }),
      ]);

      expect(cancelRes.status).toBe(200);
      expect([201, 409]).toContain(newHoldRes.status);
    });

    it('5. concurrent seat-change (replace old hold): at most one active hold remains', async () => {
      const a1 = seatsByCode.get('A1').id;
      const a2 = seatsByCode.get('A2').id;
      const b1 = seatsByCode.get('B1').id;
      const b2 = seatsByCode.get('B2').id;
      const userJwt = await signUserJwt('seat-changer');

      const initialHold = await request(app)
        .post('/api/v1/seat-holds')
        .set('authorization', `Bearer ${userJwt}`)
        .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] });
      expect(initialHold.status).toBe(201);

      const [change1, change2] = await Promise.all([
        request(app)
          .post('/api/v1/seat-holds')
          .set('authorization', `Bearer ${userJwt}`)
          .send({ showtimeId: SHOWTIME_ID, seatIds: [b1, b2] }),
        request(app)
          .post('/api/v1/seat-holds')
          .set('authorization', `Bearer ${userJwt}`)
          .send({ showtimeId: SHOWTIME_ID, seatIds: [b1, b2] }),
      ]);

      const statuses = [change1.status, change2.status].sort();
      expect(statuses[0]).toBe(201);
      expect([201, 409]).toContain(statuses[1]);

      const activeHolds = await db('seat_holds')
        .where('user_id', 'seat-changer')
        .where('status', 'active');
      expect(activeHolds).toHaveLength(1);
    });
  });

  describe('CORS preflight & checkout adapter integration', () => {
    it('allows preflight OPTIONS with X-Hold-Token & X-Guest-Token for configured origin and rejects unknown origin', async () => {
      const okPreflight = await request(app)
        .options('/api/v1/seat-holds')
        .set('origin', 'http://localhost:5173')
        .set('access-control-request-method', 'POST')
        .set('access-control-request-headers', 'Content-Type, Authorization, X-Hold-Token, X-Guest-Token');

      expect(okPreflight.status).toBe(204);
      expect(okPreflight.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      const allowHeaders = okPreflight.headers['access-control-allow-headers']?.toLowerCase() ?? '';
      expect(allowHeaders).toContain('x-hold-token');
      expect(allowHeaders).toContain('x-guest-token');
      expect(allowHeaders).toContain('authorization');
      expect(allowHeaders).toContain('content-type');

      const badOrigin = await request(app)
        .options('/api/v1/seat-holds')
        .set('origin', 'https://evil.example.com')
        .set('access-control-request-method', 'POST');
      expect(badOrigin.status).toBe(403);
    });

    it('uses the guest checkout cookie to cancel a paid ticket found by lookup', async () => {
      const checkoutApp = createApp({
        db,
        webhookSecret: env.WEBHOOK_SECRET,
        secureCookies: false,
        demo: true,
      });
      const guest = request.agent(checkoutApp);
      const a1 = seatsByCode.get('A1').id;
      const a2 = seatsByCode.get('A2').id;
      const holdRes = await guest
        .post('/api/v1/seat-holds')
        .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] })
        .expect(201);
      const { holdId, holdToken, totalAmount } = holdRes.body.data;

      expect(holdRes.headers['set-cookie'].join(';')).toContain(`cinema_guest=${holdToken}`);
      await guest.get(`/api/v1/checkout-holds/${holdId}`).expect(200);

      const checkoutRes = await guest
        .post('/api/v1/checkouts')
        .set('origin', 'http://localhost:5173')
        .send({
          holdId,
          items: [],
          contact: { name: 'Khách Guest', email: 'guest-checkout@example.com' },
          expectedTotal: totalAmount,
        })
        .expect(201);
      const checkoutId = checkoutRes.body.data.id;

      await guest
        .post(`/api/v1/checkouts/${checkoutId}/payment`)
        .set('origin', 'http://localhost:5173')
        .send({ outcome: 'succeeded' })
        .expect(202);

      const pendingCheckout = await db('checkouts').where('id', checkoutId).first();
      const event = {
        eventId: randomUUID(),
        attemptId: pendingCheckout.attempt_id,
        checkoutId,
        amount: totalAmount,
        status: 'succeeded',
        settledAt: new Date().toISOString(),
      };
      const raw = JSON.stringify(event);
      const timestamp = String(Math.floor(Date.now() / 1000));
      await guest
        .post('/internal/v1/webhooks/payment')
        .set({
          'content-type': 'application/json',
          'x-webhook-timestamp': timestamp,
          'x-webhook-signature': webhookSignature(env.WEBHOOK_SECRET, timestamp, raw),
        })
        .send(raw)
        .expect(204);

      const completedCheckout = await guest.get(`/api/v1/checkouts/${checkoutId}`).expect(200);
      expect(completedCheckout.body.data.status).toBe('succeeded');
      const { bookingCode } = completedCheckout.body.data;
      expect(bookingCode).toMatch(/^[A-Za-z0-9_-]{22}$/);

      const lookup = await guest
        .post('/api/v1/bookings/lookup')
        .send({ code: bookingCode })
        .expect(200);
      expect(lookup.body.data.status).toBe('confirmed');
      const { bookingId } = lookup.body.data.cancellation;

      const withoutSession = await request(checkoutApp)
        .post('/api/v1/bookings/lookup')
        .send({ code: bookingCode })
        .expect(200);
      expect(withoutSession.body.data).not.toHaveProperty('cancellation');
      await request(checkoutApp).post(`/api/v1/bookings/${bookingId}/cancel`).expect(401);

      await guest
        .post(`/api/v1/bookings/${bookingId}/cancel`)
        .set('origin', 'http://localhost:5173')
        .expect(200);
      const after = await guest
        .post('/api/v1/bookings/lookup')
        .send({ code: bookingCode })
        .expect(200);
      expect(after.body.data.status).toBe('cancelled');
      expect(after.body.data).not.toHaveProperty('cancellation');
      const seatMap = await guest.get(`/api/v1/showtimes/${SHOWTIME_ID}/seats`).expect(200);
      expect(seatMap.body.data.seats.filter(({ id }) => id === a1 || id === a2)).toEqual([
        expect.objectContaining({ id: a1, status: 'available' }),
        expect.objectContaining({ id: a2, status: 'available' }),
      ]);
    });

    it('shows a paid checkout in customer history and updates it after cancellation', async () => {
      const checkoutApp = createApp({
        db,
        webhookSecret: env.WEBHOOK_SECRET,
        secureCookies: false,
        demo: true,
      });

      const a1 = seatsByCode.get('A1').id;
      const a2 = seatsByCode.get('A2').id;
      const userId = 'adapter-user-1';
      const authorization = `Bearer ${await signUserJwt(userId)}`;
      const before = await request(checkoutApp)
        .get('/api/v1/bookings/me')
        .set('authorization', authorization)
        .expect(200);
      expect(before.body.data).toEqual([]);

      // 1. Hold seats via seat-booking API
      const holdRes = await request(checkoutApp)
        .post('/api/v1/seat-holds')
        .set('authorization', authorization)
        .send({ showtimeId: SHOWTIME_ID, seatIds: [a1, a2] });
      expect(holdRes.status).toBe(201);
      const { holdId, totalAmount } = holdRes.body.data;

      // 2. Inspect hold via checkout endpoint
      const inspectRes = await request(checkoutApp)
        .get(`/api/v1/checkout-holds/${holdId}`)
        .set('authorization', authorization);
      expect(inspectRes.status).toBe(200);
      expect(inspectRes.body.data.seats).toEqual(['A1', 'A2']);
      expect(inspectRes.body.data.ticketTotal).toBe(totalAmount);

      // 3. Create checkout
      const checkoutRes = await request(checkoutApp)
        .post('/api/v1/checkouts')
        .set('origin', 'http://localhost:5173')
        .set('authorization', authorization)
        .send({
          holdId,
          items: [],
          contact: { name: 'Khách Adapter', email: 'adapter@example.com' },
          expectedTotal: totalAmount,
        });
      expect(checkoutRes.status).toBe(201);
      const checkoutId = checkoutRes.body.data.id;

      // 4. Start payment (reserves hold via adapter.reserveForPayment)
      const payRes = await request(checkoutApp)
        .post(`/api/v1/checkouts/${checkoutId}/payment`)
        .set('origin', 'http://localhost:5173')
        .set('authorization', authorization)
        .send({ outcome: 'succeeded' });
      expect(payRes.status).toBe(202);

      const checkoutRow = await db('checkouts').where('id', checkoutId).first();
      expect(checkoutRow.status).toBe('pending');

      // 5. Simulate payment webhook -> adapter.confirm
      const eventId = randomUUID();
      const webhookRaw = JSON.stringify({
        eventId,
        attemptId: checkoutRow.attempt_id,
        checkoutId,
        amount: totalAmount,
        status: 'succeeded',
        settledAt: new Date().toISOString(),
      });
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = webhookSignature(env.WEBHOOK_SECRET, ts, webhookRaw);

      const hook1 = await request(checkoutApp)
        .post('/internal/v1/webhooks/payment')
        .set('content-type', 'application/json')
        .set('x-webhook-timestamp', ts)
        .set('x-webhook-signature', sig)
        .send(webhookRaw);
      expect(hook1.status).toBe(204);

      const confirmedCheckout = await db('checkouts').where('id', checkoutId).first();
      expect(confirmedCheckout.status).toBe('succeeded');
      expect(confirmedCheckout.booking_code).toMatch(/^[A-Za-z0-9_-]{22}$/);

      // 6. Repeated webhook (idempotent confirm)
      const hook2 = await request(checkoutApp)
        .post('/internal/v1/webhooks/payment')
        .set('content-type', 'application/json')
        .set('x-webhook-timestamp', ts)
        .set('x-webhook-signature', sig)
        .send(webhookRaw);
      expect(hook2.status).toBe(204);

      const bookingsForHold = await db('bookings').where('hold_id', holdId);
      expect(bookingsForHold).toHaveLength(1);

      // 7. Lookup via checkout endpoint -> adapter.lookup
      const lookupRes = await request(checkoutApp)
        .post('/api/v1/bookings/lookup')
        .send({ code: confirmedCheckout.booking_code });
      expect(lookupRes.status).toBe(200);
      expect(lookupRes.body.data.status).toBe('confirmed');
      expect(lookupRes.body.data.seats).toEqual(['A1', 'A2']);

      const [booking] = bookingsForHold;
      const history = await request(checkoutApp)
        .get('/api/v1/bookings/me')
        .set('authorization', authorization)
        .expect(200);
      expect(history.body.data).toEqual([
        expect.objectContaining({ id: booking.id, status: 'paid' }),
      ]);

      const detailPath = `/api/v1/bookings/${booking.id}`;
      const otherCustomer = `Bearer ${await signUserJwt('adapter-other-customer')}`;
      await request(checkoutApp).get(detailPath).set('authorization', otherCustomer).expect(404);
      await request(checkoutApp).get(detailPath).set('authorization', authorization).expect(200);
      await request(checkoutApp)
        .post(`${detailPath}/cancel`)
        .set('authorization', authorization)
        .expect(200);
      const after = await request(checkoutApp)
        .get('/api/v1/bookings/me')
        .set('authorization', authorization)
        .expect(200);
      expect(after.body.data).toEqual([
        expect.objectContaining({ id: booking.id, status: 'cancelled' }),
      ]);

      // Expired hold rejected in checkout
      const b1 = seatsByCode.get('B1').id;
      const b2 = seatsByCode.get('B2').id;
      const hold2 = await request(checkoutApp)
        .post('/api/v1/seat-holds')
        .set('authorization', authorization)
        .send({ showtimeId: SHOWTIME_ID, seatIds: [b1, b2] });
      expect(hold2.status).toBe(201);

      await db('seat_holds')
        .where('id', hold2.body.data.holdId)
        .update({ expires_at: new Date(Date.now() - 5000) });

      const expiredCheckout = await request(checkoutApp)
        .post('/api/v1/checkouts')
        .set('origin', 'http://localhost:5173')
        .set('authorization', authorization)
        .send({
          holdId: hold2.body.data.holdId,
          items: [],
          contact: { name: 'Khách Adapter', email: 'adapter@example.com' },
          expectedTotal: hold2.body.data.totalAmount,
        });
      expect(expiredCheckout.status).toBe(409);
    });

    it('handles payment hold status: blocks other requests while valid, expires when past expires_at', async () => {
      const c1 = seatsByCode.get('C1').id;
      const c2 = seatsByCode.get('C2').id;
      const d1 = seatsByCode.get('D1').id;
      const d2 = seatsByCode.get('D2').id;
      const user1Jwt = await signUserJwt('payment-hold-user-1');
      const user2Jwt = await signUserJwt('payment-hold-user-2');

      const holdRes = await request(app)
        .post('/api/v1/seat-holds')
        .set('authorization', `Bearer ${user1Jwt}`)
        .send({ showtimeId: SHOWTIME_ID, seatIds: [c1, c2] });
      expect(holdRes.status).toBe(201);
      const holdId = holdRes.body.data.holdId;

      // Transition hold to 'payment' (simulating checkout reserveForPayment)
      await db('seat_holds').where('id', holdId).update({ status: 'payment' });

      // Another user cannot hold the same seats while payment hold is not expired -> 409
      const blocked = await request(app)
        .post('/api/v1/seat-holds')
        .set('authorization', `Bearer ${user2Jwt}`)
        .send({ showtimeId: SHOWTIME_ID, seatIds: [c1, c2] });
      expect(blocked.status).toBe(409);

      // Owner cannot manually DELETE a hold in 'payment' -> 409
      const delBlocked = await request(app)
        .delete(`/api/v1/seat-holds/${holdId}`)
        .set('authorization', `Bearer ${user1Jwt}`);
      expect(delBlocked.status).toBe(409);

      // Expire the 'payment' hold
      await db('seat_holds')
        .where('id', holdId)
        .update({ expires_at: new Date(Date.now() - 5000) });

      // Another user can now hold C1, C2 directly (stale 'payment' hold expired inside transaction)
      const takeover = await request(app)
        .post('/api/v1/seat-holds')
        .set('authorization', `Bearer ${user2Jwt}`)
        .send({ showtimeId: SHOWTIME_ID, seatIds: [c1, c2] });
      expect(takeover.status).toBe(201);

      const oldHold = await db('seat_holds').where('id', holdId).first();
      expect(oldHold.status).toBe('expired');

      // Also verify cleanupExpiredRecords cleans up expired 'payment' holds
      const hold2 = await request(app)
        .post('/api/v1/seat-holds')
        .set('authorization', `Bearer ${user1Jwt}`)
        .send({ showtimeId: SHOWTIME_ID, seatIds: [d1, d2] });
      expect(hold2.status).toBe(201);
      await db('seat_holds')
        .where('id', hold2.body.data.holdId)
        .update({ status: 'payment', expires_at: new Date(Date.now() - 5000) });

      const cleaned = await cleanupExpiredRecords(db);
      expect(cleaned.expiredHoldIds).toContain(hold2.body.data.holdId);
    });

    it('reserveForPayment extends expires_at by BOOKING_PAYMENT_TTL_SECONDS and preserves non-expired payment holds during cleanup', async () => {
      const e1 = seatsByCode.get('E1').id;
      const e2 = seatsByCode.get('E2').id;
      const userJwt = await signUserJwt('extend-payment-user');

      const holdRes = await request(app)
        .post('/api/v1/seat-holds')
        .set('authorization', `Bearer ${userJwt}`)
        .send({ showtimeId: SHOWTIME_ID, seatIds: [e1, e2] });
      expect(holdRes.status).toBe(201);
      const holdId = holdRes.body.data.holdId;

      // Shorten hold expires_at to 10s from now before starting payment
      const shortExpiry = new Date(Date.now() + 10_000);
      await db('seat_holds').where('id', holdId).update({ expires_at: shortExpiry });

      const { createSeatBookingCheckoutAdapter } = await import(
        '../src/modules/seat-booking/checkout-adapter.js'
      );
      const adapter = createSeatBookingCheckoutAdapter(db, {
        paymentTtlSeconds: env.BOOKING_PAYMENT_TTL_SECONDS,
      });

      const checkoutId = randomUUID();
      await db.transaction(async (trx) => {
        await adapter.reserveForPayment(trx, {
          holdId,
          checkoutId,
          userId: 'extend-payment-user',
        });
      });

      const updatedHold = await db('seat_holds').where('id', holdId).first();
      expect(updatedHold.status).toBe('payment');
      expect(new Date(updatedHold.expires_at).getTime()).toBeGreaterThan(
        shortExpiry.getTime() + (env.BOOKING_PAYMENT_TTL_SECONDS - 30) * 1000
      );

      // Non-expired 'payment' hold is NOT released by cleanupExpiredRecords
      const notExpiredCleanup = await cleanupExpiredRecords(db);
      expect(notExpiredCleanup.expiredHoldIds).not.toContain(holdId);
      const stillPayment = await db('seat_holds').where('id', holdId).first();
      expect(stillPayment.status).toBe('payment');
    });
  });

  describe('cancellation from booking lookup', () => {
    const lookupPath = '/api/v1/bookings/lookup';
    const allowedOrigin = env.CORS_ORIGINS.split(',')[0].trim();

    function lookupTicket(code, headers = {}) {
      return request(app).post(lookupPath).set(headers).send({ code }).expect(200);
    }

    async function seedLookupBooking({ userId = null, guestToken = null } = {}) {
      const id = randomUUID();
      const code = id.replaceAll('-', '');
      const seat = seatsByCode.get('A1');
      await db('bookings').insert({
        id,
        booking_code: code,
        showtime_id: SHOWTIME_ID,
        user_id: userId,
        guest_token_hash: guestToken ? hashToken(guestToken) : null,
        customer_name: 'Lookup Test',
        customer_email: 'lookup@example.test',
        customer_phone: '0901234567',
        total_amount: seat.price,
        status: 'paid',
        expires_at: new Date(Date.now() + 600_000),
      });
      await db('booking_seats').insert({
        booking_id: id,
        showtime_seat_id: seat.id,
        seat_code: seat.seat_code,
        seat_type: seat.seat_type,
        unit_price: seat.price,
      });
      return { id, code, cancelPath: `/api/v1/bookings/${id}/cancel` };
    }

    it('offers cancellation to the owner and rechecks the cutoff on POST', async () => {
      const { id, code, cancelPath } = await seedLookupBooking({ userId: HISTORY_USER_ID });
      const owner = `Bearer ${await signUserJwt(HISTORY_USER_ID)}`;
      const other = `Bearer ${await signUserJwt(OTHER_HISTORY_USER_ID)}`;
      const publicResult = await lookupTicket(code);
      expect(publicResult.body.data).not.toHaveProperty('cancellation');
      expect(publicResult.body.data.maskedEmail).toBe('l***@example.test');
      expect(JSON.stringify(publicResult.body)).not.toContain(id);
      const otherResult = await lookupTicket(code, { authorization: other });
      expect(otherResult.body.data).not.toHaveProperty('cancellation');
      await request(app).post(cancelPath).set('authorization', other).expect(404);

      const eligible = await lookupTicket(code, { authorization: owner });
      expect(eligible.body.data.cancellation).toEqual({ bookingId: id });
      await db('showtimes')
        .where({ id: SHOWTIME_ID })
        .update({ starts_at: new Date(Date.now() - 60_000) });
      await request(app).post(cancelPath).set('authorization', owner).expect(409);
      const tooLate = await lookupTicket(code, { authorization: owner });
      expect(tooLate.body.data).not.toHaveProperty('cancellation');
    });

    it('supports guest credentials and checks Origin before using the cookie', async () => {
      const guestToken = 'g'.repeat(32);
      const { id, code, cancelPath } = await seedLookupBooking({ guestToken });
      const cookie = `cinema_guest=${guestToken}`;
      const missingOwner = await lookupTicket(code, { Cookie: `cinema_guest=${'x'.repeat(32)}` });
      expect(missingOwner.body.data).not.toHaveProperty('cancellation');
      const headerResult = await lookupTicket(code, { 'x-guest-token': guestToken });
      expect(headerResult.body.data.cancellation).toEqual({ bookingId: id });
      const eligible = await lookupTicket(code, { Cookie: cookie }).expect('Cache-Control', 'no-store');
      expect(eligible.body.data.cancellation).toEqual({ bookingId: id });
      expect(JSON.stringify(eligible.body)).not.toContain(guestToken);

      await request(app).post(cancelPath).set('Cookie', cookie).expect(403);
      await request(app)
        .post(cancelPath)
        .set('Cookie', cookie)
        .set('Origin', 'https://untrusted.example')
        .expect(403);
      await request(app).post(cancelPath).expect(401);
      await request(app).post(cancelPath).set('Cookie', cookie).set('Origin', allowedOrigin).expect(200);
      const after = await lookupTicket(code, { Cookie: cookie });
      expect(after.body.data.status).toBe('cancelled');
      expect(after.body.data).not.toHaveProperty('cancellation');
      expect(await db('booking_seats').where({ booking_id: id }).first('is_active')).toEqual({
        is_active: false,
      });
    });
  });

  describe('GET /api/v1/bookings/me', () => {
    const path = '/api/v1/bookings/me';

    it('returns a private page containing only the customer history DTO', async () => {
      await insertHistoryBookings(db);
      const authorization = `Bearer ${await signUserJwt(HISTORY_USER_ID)}`;
      const res = await request(app).get(path).set('authorization', authorization).query({
        page: 2,
        pageSize: 2,
      });

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toEqual({
        data: [
          {
            id: HISTORY_BOOKING_IDS[0],
            bookingCode: HISTORY_BOOKING_IDS[0].replaceAll('-', ''),
            status: 'paid',
            totalAmount: 120_000,
            createdAt: '2026-12-19T10:00:00.000Z',
            showtime: {
              id: SHOWTIME_ID,
              movieTitle: expect.any(String),
              cinemaName: expect.any(String),
              screenName: expect.any(String),
              startsAt: expect.any(String),
            },
          },
        ],
        meta: { page: 2, pageSize: 2, total: 3 },
      });

      const detail = await request(app)
        .get(`/api/v1/bookings/${HISTORY_BOOKING_IDS[0]}`)
        .set('authorization', authorization);
      expect(detail.status).toBe(200);
      expect(detail.body.data.id).toBe(HISTORY_BOOKING_IDS[0]);
    });

    it('returns an empty page with default pagination for a customer without bookings', async () => {
      await insertHistoryBookings(db);
      const token = await signUserJwt('new-customer');
      const res = await request(app).get(path).set('authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toEqual({ data: [], meta: { page: 1, pageSize: 20, total: 0 } });
    });

    it('requires valid customer authentication', async () => {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).get(path).set('authorization', 'Bearer invalid')).status).toBe(401);

      const token = await signAccessToken({ id: 'history-admin', role: 'admin' });
      expect((await request(app).get(path).set('authorization', `Bearer ${token}`)).status).toBe(403);
    });

    it('rejects invalid pagination and a client-supplied owner', async () => {
      const authorization = `Bearer ${await signUserJwt(HISTORY_USER_ID)}`;
      const oversizedPage = await request(app)
        .get(path)
        .set('authorization', authorization)
        .query({ pageSize: 101 });
      expect(oversizedPage.status).toBe(422);

      const suppliedOwner = await request(app)
        .get(path)
        .set('authorization', authorization)
        .query({ userId: OTHER_HISTORY_USER_ID });
      expect(suppliedOwner.status).toBe(422);
    });
  });
});
