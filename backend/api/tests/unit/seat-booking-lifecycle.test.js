import { describe, expect, it } from 'vitest';
import { checkInBooking } from '../../src/modules/seat-booking/checkin.js';
import { createSeatHold } from '../../src/modules/seat-booking/service.js';

function createShowtimeQueryDb(showtime) {
  const builder = {
    where: () => builder,
    select: () => builder,
    first: async () => showtime,
  };
  return () => builder;
}

describe('showtime status lifecycle alignment', () => {
  it('blocks createSeatHold when showtime is still scheduled (not on_sale)', async () => {
    const db = createShowtimeQueryDb({
      id: '11111111-1111-4111-8111-111111111101',
      status: 'scheduled',
    });

    await expect(
      createSeatHold(db, {
        showtimeId: '11111111-1111-4111-8111-111111111101',
        seatIds: ['22222222-2222-4222-8222-222222222201'],
        userId: 'user-1',
        clientIpHash: 'hash',
        config: { seatHoldTtlSeconds: 600 },
      })
    ).rejects.toMatchObject({ status: 409 });
  });

  it('rejects checkInBooking when showtime is scheduled and allows on_sale or started', async () => {
    function makeCheckinDb(showtimeStatus) {
      const trx = (table) => {
        const state = { table };
        const q = {
          where: () => q,
          forUpdate: () => q,
          orderBy: () => q,
          select: async () => [{ seat_code: 'A1' }],
          insert: () => ({
            returning: async () => [{ checked_in_at: new Date('2026-12-19T07:00:00Z') }],
          }),
          first: async () => {
            if (state.table === 'bookings') {
              return {
                id: 'b-1',
                booking_code: 'demo_paid_ticket_code_0001',
                showtime_id: 's-1',
                status: 'paid',
              };
            }
            if (state.table === 'showtimes') {
              return {
                id: 's-1',
                cinema_id: 'c-1',
                movie_title: 'Đào, Phở và Piano',
                cinema_name: 'CGV Vincom Đồng Khởi',
                status: showtimeStatus,
              };
            }
            return null;
          },
        };
        return q;
      };
      return { transaction: (fn) => fn(trx) };
    }

    const staff = { id: 'u-staff', role: 'staff', cinemaId: 'c-1' };

    await expect(
      checkInBooking(makeCheckinDb('scheduled'), { code: 'demo_paid_ticket_code_0001', staff })
    ).rejects.toMatchObject({ status: 409 });

    for (const allowedStatus of ['on_sale', 'started']) {
      const res = await checkInBooking(makeCheckinDb(allowedStatus), {
        code: 'demo_paid_ticket_code_0001',
        staff,
      });
      expect(res.bookingCode).toBe('demo_paid_ticket_code_0001');
      expect(res.seats).toEqual(['A1']);
    }
  });
});
