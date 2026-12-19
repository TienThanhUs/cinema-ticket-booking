import { SHOWTIME_IDS } from './04_seat_booking.js';

const DEMO_BOOKINGS = {
  readyForCheckin: {
    id: '33333333-3333-4333-8333-333333333301',
    bookingCode: 'demo_paid_ticket_code_0001',
    showtimeId: SHOWTIME_IDS.evening,
    userId: '10000000-0000-4000-8000-000000000004',
    customerName: 'Khách Hàng Demo',
    customerEmail: 'customer@cinema.vn',
    customerPhone: '0904444444',
    seatCodes: ['A1', 'A2'],
  },
  alreadyCheckedIn: {
    id: '33333333-3333-4333-8333-333333333302',
    bookingCode: 'demo_checkedin_ticket_0002',
    showtimeId: SHOWTIME_IDS.evening,
    userId: null,
    customerName: 'Khách Vãng Lai Demo',
    customerEmail: 'guest@cinema.vn',
    customerPhone: '0909999999',
    seatCodes: ['B1'],
  },
};

export async function seed(knex) {
  const now = new Date();
  const staffUser = await knex('users').where('email', 'staff@cinema.vn').first('id');

  for (const item of Object.values(DEMO_BOOKINGS)) {
    const existing = await knex('bookings').where('id', item.id).first('id');
    if (existing) continue;

    const seats = await knex('showtime_seats')
      .where('showtime_id', item.showtimeId)
      .whereIn('seat_code', item.seatCodes)
      .select('id', 'seat_code', 'seat_type', 'price');

    if (seats.length !== item.seatCodes.length) continue;

    const totalAmount = seats.reduce((sum, s) => sum + s.price, 0);

    await knex('bookings')
      .insert({
        id: item.id,
        booking_code: item.bookingCode,
        showtime_id: item.showtimeId,
        user_id: item.userId,
        customer_name: item.customerName,
        customer_email: item.customerEmail,
        customer_phone: item.customerPhone,
        total_amount: totalAmount,
        status: 'paid',
        expires_at: new Date(now.getTime() + 15 * 60 * 1000),
        paid_at: now,
      })
      .onConflict('id')
      .ignore();

    await knex('booking_seats')
      .insert(
        seats.map((seat) => ({
          booking_id: item.id,
          showtime_seat_id: seat.id,
          seat_code: seat.seat_code,
          seat_type: seat.seat_type,
          unit_price: seat.price,
          is_active: true,
        }))
      )
      .onConflict(['booking_id', 'showtime_seat_id'])
      .ignore();
  }

  if (staffUser) {
    await knex('booking_checkins')
      .insert({
        booking_id: DEMO_BOOKINGS.alreadyCheckedIn.id,
        staff_user_id: staffUser.id,
      })
      .onConflict('booking_id')
      .ignore();
  }
}
