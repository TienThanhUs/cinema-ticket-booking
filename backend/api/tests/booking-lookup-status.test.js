import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import {
  createSeatBookingCheckoutAdapter,
  getBookingLookupStatus,
} from '../src/modules/seat-booking/checkout-adapter.js';

const now = new Date('2026-12-14T08:00:00.000Z');

describe('booking lookup status', () => {
  it.each([
    ['paid', '2026-12-14T09:00:00.000Z', 'confirmed'],
    ['pending', '2026-12-14T08:00:00.001Z', 'pending'],
    ['pending', '2026-12-14T08:00:00.000Z', 'expired'],
    ['pending', '2026-12-14T07:59:59.999Z', 'expired'],
    ['expired', '2026-12-14T09:00:00.000Z', 'expired'],
    ['cancelled', '2026-12-14T09:00:00.000Z', 'cancelled'],
  ])('maps %s with expiry %s to %s', (status, expiresAt, expected) => {
    expect(getBookingLookupStatus({ status, expires_at: expiresAt }, now)).toBe(expected);
  });

  it('rejects unknown booking statuses instead of treating them as confirmed', () => {
    expect(() => getBookingLookupStatus({ status: 'refunded', expires_at: now }, now)).toThrow(
      'Trạng thái đặt chỗ không hợp lệ'
    );
  });

  it('calculates expiry without mutating the booking row', () => {
    const booking = Object.freeze({ status: 'pending', expires_at: now });

    expect(getBookingLookupStatus(booking, now)).toBe('expired');
    expect(booking.status).toBe('pending');
  });

  it('reads booking expiry without updating any database row', async () => {
    const booking = {
      id: 'booking-id',
      showtime_id: 'showtime-id',
      status: 'pending',
      expires_at: new Date(0),
      customer_email: 'guest@example.test',
    };
    const queries = [];
    const db = (table) => {
      queries.push(table);
      const query = {
        where() {
          return query;
        },
        orderBy() {
          return query;
        },
        select() {
          return query;
        },
        async first() {
          if (table === 'bookings') return booking;
          if (table === 'showtimes')
            return {
              movie_title: 'Phim',
              cinema_name: 'Rạp',
              starts_at: new Date('2026-12-14T10:00:00Z'),
            };
          throw new Error(`Unexpected first query on ${table}`);
        },
        then(resolve) {
          if (table !== 'booking_seats') throw new Error(`Unexpected list query on ${table}`);
          return Promise.resolve([{ seat_code: 'A1' }]).then(resolve);
        },
      };
      return query;
    };

    const result = await createSeatBookingCheckoutAdapter(db).lookup(db, { code: 'm'.repeat(22) });

    expect(result.status).toBe('expired');
    expect(booking.status).toBe('pending');
    expect(queries).toEqual(['bookings', 'showtimes', 'booking_seats']);
  });

  it('keeps lookup fields, masks the email, and sends no-store headers', async () => {
    const app = createApp({
      booking: {
        async lookup() {
          return {
            movieTitle: 'Phim kiểm thử',
            cinemaName: 'Rạp kiểm thử',
            startsAt: '2026-12-14T10:00:00.000Z',
            seats: ['A1', 'A2'],
            status: 'confirmed',
            email: 'guest@example.test',
          };
        },
      },
    });

    const response = await request(app)
      .post('/api/v1/bookings/lookup')
      .send({ code: 'm'.repeat(22) })
      .expect(200)
      .expect('Cache-Control', 'no-store');

    expect(response.body.data).toMatchObject({
      movieTitle: 'Phim kiểm thử',
      cinemaName: 'Rạp kiểm thử',
      seats: ['A1', 'A2'],
      status: 'confirmed',
      maskedEmail: 'g***@example.test',
    });
    expect(JSON.stringify(response.body)).not.toContain('guest@example.test');
  });
});
