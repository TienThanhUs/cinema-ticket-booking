import { randomBytes, randomUUID } from 'node:crypto';
import knex from 'knex';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import knexConfig from '../knexfile.js';
import { createApp } from '../src/app.js';
import { signAccessToken } from '../src/utils/jwt.js';

const databaseUrl = process.env.API_TEST_DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;
const cinemaId = randomUUID();

describeDb('staff ticket check-in (PostgreSQL)', () => {
  let db;
  let app;
  const ids = [];
  const showtimeIds = [];
  beforeAll(async () => {
    if (!new URL(databaseUrl).pathname.endsWith('_test'))
      throw new Error('A test database is required');
    db = knex({ ...knexConfig.test, connection: databaseUrl });
    await db.migrate.latest();
    app = createApp({ db });
  });
  afterAll(async () => {
    if (db) {
      await db('booking_checkins').whereIn('booking_id', ids).del();
      await db('bookings').whereIn('id', ids).del();
      await db('showtimes').whereIn('id', showtimeIds).del();
      await db.destroy();
    }
  });

  async function seedBooking(status = 'paid', showtimeStatus = 'on_sale') {
    const id = randomUUID();
    const showtimeId = randomUUID();
    const seatId = randomUUID();
    const code = randomBytes(16).toString('base64url');
    ids.push(id);
    showtimeIds.push(showtimeId);
    await db('showtimes').insert({
      id: showtimeId,
      cinema_id: cinemaId,
      movie_title: 'Phim kiểm thử',
      cinema_name: 'Rạp kiểm thử',
      screen_name: 'Phòng 1',
      starts_at: new Date(Date.now() + 3600000),
      status: showtimeStatus,
    });
    await db('showtime_seats').insert({
      id: seatId,
      showtime_id: showtimeId,
      seat_code: 'A1',
      row_label: 'A',
      col_number: 1,
      seat_type: 'standard',
      price: 75000,
    });
    await db('bookings').insert({
      id,
      booking_code: code,
      showtime_id: showtimeId,
      customer_name: 'Khách',
      customer_email: 'guest@example.test',
      customer_phone: '0000000000',
      total_amount: 75000,
      status,
      expires_at: new Date(Date.now() + 60000),
    });
    await db('booking_seats').insert({
      id: randomUUID(),
      booking_id: id,
      showtime_seat_id: seatId,
      seat_code: 'A1',
      seat_type: 'standard',
      unit_price: 75000,
    });
    return { id, code };
  }
  const auth = async (role = 'staff', assignedCinemaId = cinemaId) =>
    'Bearer ' + (await signAccessToken({ id: randomUUID(), role, cinemaId: assignedCinemaId }));

  it('checks in a paid QR code once and prevents concurrent reuse', async () => {
    const { code } = await seedBooking();
    const token = await auth();
    const responses = await Promise.all(
      [1, 2].map(() =>
        request(app)
          .post('/api/v1/checkins')
          .set('authorization', token)
          .send({ bookingCode: code })
      )
    );
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 201).body.data.seats).toEqual(['A1']);
    expect(await db('booking_checkins').where('booking_id', ids.at(-1))).toHaveLength(1);
  });

  it.each(['pending', 'expired', 'cancelled'])('rejects %s tickets', async (status) => {
    const { code } = await seedBooking(status);
    await request(app)
      .post('/api/v1/checkins')
      .set('authorization', await auth())
      .send({ bookingCode: code })
      .expect(409);
  });

  it('rejects invalid codes, unknown tickets, unauthorized roles and another cinema', async () => {
    const { code } = await seedBooking();
    await request(app).post('/api/v1/checkins').send({ bookingCode: code }).expect(401);
    await request(app)
      .post('/api/v1/checkins')
      .set('authorization', await auth('customer'))
      .send({ bookingCode: code })
      .expect(403);
    await request(app)
      .post('/api/v1/checkins')
      .set('authorization', await auth('staff', randomUUID()))
      .send({ bookingCode: code })
      .expect(403);
    await request(app)
      .post('/api/v1/checkins')
      .set('authorization', await auth())
      .send({ bookingCode: 'bad' })
      .expect(422);
    await request(app)
      .post('/api/v1/checkins')
      .set('authorization', await auth())
      .send({ bookingCode: randomBytes(16).toString('base64url') })
      .expect(404);
  });
});
