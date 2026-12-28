import { apiFetch } from '../../lib/api.js';

export const BOOKING_HISTORY_QUERY_KEY = ['booking-history'];

export function fetchSeatMap(showtimeId) {
  return apiFetch(`/api/v1/showtimes/${showtimeId}/seats`);
}

export function createSeatHold({ showtimeId, seatIds, holdToken }) {
  return apiFetch('/api/v1/seat-holds', {
    method: 'POST',
    headers: holdToken ? { 'x-hold-token': holdToken } : undefined,
    body: JSON.stringify({ showtimeId, seatIds }),
  });
}

export function releaseSeatHold({ holdId, holdToken }) {
  return apiFetch(`/api/v1/seat-holds/${holdId}`, {
    method: 'DELETE',
    headers: holdToken ? { 'x-hold-token': holdToken } : undefined,
  });
}

export function createBooking({ holdId, holdToken, customerName, customerEmail, customerPhone }) {
  return apiFetch('/api/v1/bookings', {
    method: 'POST',
    headers: holdToken ? { 'x-hold-token': holdToken } : undefined,
    body: JSON.stringify({ holdId, customerName, customerEmail, customerPhone }),
  });
}

export function fetchBooking({ bookingId, guestToken }) {
  return apiFetch(`/api/v1/bookings/${bookingId}`, {
    headers: guestToken ? { 'x-guest-token': guestToken } : undefined,
  });
}

export function fetchBookingHistory({ page, pageSize, signal }) {
  const query = new URLSearchParams({ page, pageSize });
  return apiFetch(`/api/v1/bookings/me?${query}`, { signal });
}

export function cancelBooking({ bookingId, guestToken, reason }) {
  return apiFetch(`/api/v1/bookings/${bookingId}/cancel`, {
    method: 'POST',
    headers: guestToken ? { 'x-guest-token': guestToken } : undefined,
    body: JSON.stringify(reason ? { reason } : {}),
  });
}
