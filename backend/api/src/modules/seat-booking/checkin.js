import { HttpError } from '@cinema/shared/server/http';

export async function checkInBooking(db, { code, staff }) {
  return db.transaction(async (trx) => {
    const booking = await trx('bookings').where('booking_code', code).forUpdate().first();
    if (!booking) throw new HttpError(404, 'Không tìm thấy vé');
    const showtime = await trx('showtimes').where('id', booking.showtime_id).first();
    if (!showtime) throw new HttpError(404, 'Không tìm thấy suất chiếu');
    if (staff.role !== 'admin' && (!showtime.cinema_id || showtime.cinema_id !== staff.cinemaId)) {
      throw new HttpError(403, 'Bạn không có quyền soát vé tại rạp này');
    }
    if (booking.status === 'cancelled') throw new HttpError(409, 'Vé đã bị hủy');
    if (booking.status !== 'paid' || !['on_sale', 'started'].includes(showtime.status)) {
      throw new HttpError(409, 'Vé chưa thanh toán, đã hết hạn hoặc suất chiếu chưa mở bán');
    }
    const existing = await trx('booking_checkins').where('booking_id', booking.id).first();
    if (existing) throw new HttpError(409, 'Vé đã được soát');
    const [checkin] = await trx('booking_checkins')
      .insert({ booking_id: booking.id, staff_user_id: staff.id })
      .returning('checked_in_at');
    const seats = await trx('booking_seats')
      .where('booking_id', booking.id)
      .orderBy('seat_code', 'asc')
      .select('seat_code');
    return {
      bookingCode: booking.booking_code,
      movieTitle: showtime.movie_title,
      cinemaName: showtime.cinema_name,
      seats: seats.map((seat) => seat.seat_code),
      checkedInAt: new Date(checkin.checked_in_at).toISOString(),
    };
  });
}
