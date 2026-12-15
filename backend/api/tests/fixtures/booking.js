import { randomBytes, randomUUID } from 'node:crypto';
import { HttpError } from '@cinema/shared/server/http';
import { getGuestSession } from '../../src/modules/checkout-routes.js';
import { signAccessToken } from '../../src/utils/jwt.js';

const guestOwner = ({ userId, guestToken }) =>
  userId ? 'user:' + userId : guestToken ? 'guest:' + guestToken : null;

export async function prepare(db) {
  await db.raw(`CREATE TABLE IF NOT EXISTS fixture_holds (
    id uuid PRIMARY KEY, owner text NOT NULL, details jsonb NOT NULL, checkout_id uuid,
    status text NOT NULL DEFAULT 'held', booking_code text UNIQUE, email text
  )`);
}

export async function seedHold(db, owner, { details = {}, id = randomUUID() } = {}) {
  const hold = {
    movieTitle: 'Chuyến tàu mùa hè',
    cinemaName: 'Rạp Trung Tâm',
    startsAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    seats: ['A1', 'A2'],
    ticketTotal: 180000,
    ...details,
  };
  await db('fixture_holds').insert({ id, owner: guestOwner(owner), details: hold });
  return { id, hold };
}

export const booking = {
  async inspectHold(trx, options) {
    const row = await trx('fixture_holds')
      .where({ id: options.holdId, owner: guestOwner(options) })
      .first();
    return row?.status === 'held' ? row.details : null;
  },
  async reserveForPayment(trx, options) {
    const count = await trx('fixture_holds')
      .where({ id: options.holdId, owner: guestOwner(options), status: 'held' })
      .whereRaw("(details->>'expiresAt')::timestamptz > now()")
      .update({ status: 'payment', checkout_id: options.checkoutId });
    if (!count) throw new HttpError(409, 'Ghế không còn khả dụng');
  },
  async confirm(trx, options) {
    const code = randomBytes(16).toString('base64url');
    const count = await trx('fixture_holds')
      .where({ id: options.holdId, checkout_id: options.checkoutId, status: 'payment' })
      .update({ status: 'confirmed', booking_code: code, email: options.contact.email });
    if (!count) throw new Error('Fixture reservation unavailable');
    return code;
  },
  async release(trx, options) {
    await trx('fixture_holds')
      .where({ id: options.holdId, checkout_id: options.checkoutId, status: 'payment' })
      .update({ status: 'released' });
  },
  async lookup(trx, { code }) {
    const row = await trx('fixture_holds').where('booking_code', code).first();
    return row && { ...row.details, status: row.status, email: row.email };
  },
};

const users = new Map();
export function identity(req) {
  return users.get(req.cookies?.fixture_user) ?? null;
}

export function installFixtureRoutes(app, db) {
  if (process.env.ENABLE_CHECKOUT_TEST_FIXTURES !== 'true')
    throw new Error('Checkout test fixtures are disabled');
  app.post('/api/v1/_fixtures/checkin-ticket', async (req, res) => {
    const status = req.body?.status === 'cancelled' ? 'cancelled' : 'paid';
    const cinemaId = randomUUID();
    const showtimeId = randomUUID();
    const seatId = randomUUID();
    const bookingId = randomUUID();
    const bookingCode = randomBytes(16).toString('base64url');
    await db.transaction(async (trx) => {
      await trx('showtimes').insert({
        id: showtimeId,
        cinema_id: cinemaId,
        movie_title: 'Phim kiểm thử',
        cinema_name: 'Rạp kiểm thử',
        screen_name: 'Phòng 1',
        starts_at: new Date(Date.now() + 3600000),
        status: 'scheduled',
      });
      await trx('showtime_seats').insert({
        id: seatId,
        showtime_id: showtimeId,
        seat_code: 'A1',
        row_label: 'A',
        col_number: 1,
        seat_type: 'standard',
        price: 75000,
      });
      await trx('bookings').insert({
        id: bookingId,
        booking_code: bookingCode,
        showtime_id: showtimeId,
        customer_name: 'Khách kiểm thử',
        customer_email: 'guest@example.test',
        customer_phone: '0000000000',
        total_amount: 75000,
        status,
        expires_at: new Date(),
        paid_at: status === 'paid' ? new Date() : null,
      });
      await trx('booking_seats').insert({
        id: randomUUID(),
        booking_id: bookingId,
        showtime_seat_id: seatId,
        seat_code: 'A1',
        seat_type: 'standard',
        unit_price: 75000,
      });
    });
    const accessToken = await signAccessToken({ id: randomUUID(), role: 'staff', cinemaId });
    res.setHeader('cache-control', 'no-store');
    res.json({ bookingCode, accessToken });
  });
  app.post('/api/v1/_fixtures/holds', async (req, res) => {
    const cookieOptions = { httpOnly: true, sameSite: 'strict', path: '/api/v1' };
    users.delete(req.cookies?.fixture_user);
    res.setHeader('cache-control', 'no-store');
    const login = req.body?.login;
    let owner;
    if (login === 'customer' || login === 'admin') {
      const token = randomBytes(32).toString('base64url');
      const user = {
        id: randomUUID(),
        role: login,
        contact: {
          name: 'Khách dùng để kiểm thử',
          email: 'customer@example.test',
        },
      };
      users.set(token, user);
      res.cookie('fixture_user', token, cookieOptions);
      owner = { userId: user.id };
    } else {
      res.clearCookie('fixture_user', cookieOptions);
      owner = { guestToken: getGuestSession(req, res, { create: true, secure: false }) };
    }
    const seeded = await seedHold(db, owner);
    res.json({ id: seeded.id });
  });
}
