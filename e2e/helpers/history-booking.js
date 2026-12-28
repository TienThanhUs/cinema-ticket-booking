import { expect } from '@playwright/test';
import { apiRequest, responseData } from './test-data.js';

export const historyPath = '/api/v1/bookings/me';

export function customerRequest(context, accessToken, origin) {
  const headers = { authorization: `Bearer ${accessToken}`, origin };
  return (method, path, data, acceptedStatus) =>
    apiRequest(context, method, path, { headers, data }, acceptedStatus);
}

export async function payForHistoryTicket(fixture, customer, request, { cleanupPaidBooking } = {}) {
  const { showtime, unitPrice, beforeTeardown } = fixture;
  const map = await responseData(await request('GET', `/api/v1/showtimes/${showtime.id}/seats`));
  expect(map.showtime.id).toBe(showtime.id);
  const seats = map.seats.map(({ seatCode, seatType, price, status }) => ({
    seatCode,
    seatType,
    unitPrice: price,
    status,
  }));
  expect(seats).toEqual([
    { seatCode: 'A1', seatType: 'standard', unitPrice, status: 'available' },
    { seatCode: 'A2', seatType: 'standard', unitPrice, status: 'available' },
  ]);
  const expectedTotal = unitPrice * seats.length;
  const { holdId } = await responseData(
    await request('POST', '/api/v1/seat-holds', {
      showtimeId: showtime.id,
      seatIds: map.seats.map(({ id }) => id),
    })
  );
  let checkoutPath = null;
  async function findBooking(code) {
    const { data } = await (await request('GET', historyPath)).json();
    const matches = data.filter(
      (row) => row.bookingCode === code && row.showtime.id === showtime.id
    );
    expect(matches.length).toBe(1);
    return matches[0];
  }

  beforeTeardown(async () => {
    let checkout;
    if (checkoutPath) {
      await expect
        .poll(
          async () => {
            checkout = await responseData(await request('GET', checkoutPath));
            return checkout.status;
          },
          { timeout: 15000 }
        )
        .not.toBe('pending');
    }
    if (!checkout || checkout.status === 'ready') {
      await request('DELETE', `/api/v1/seat-holds/${holdId}`);
    }
    if (checkout?.status === 'succeeded') {
      const booking = await findBooking(checkout.bookingCode);
      if (cleanupPaidBooking) {
        await cleanupPaidBooking(booking);
        return;
      }
      const path = `/api/v1/bookings/${booking.id}`;
      await request('POST', `${path}/cancel`, { reason: 'Task 11 E2E cleanup' });
      const stored = await responseData(await request('GET', path));
      expect({ id: stored.id, status: stored.status }).toEqual({
        id: booking.id,
        status: 'cancelled',
      });
    }
  });

  const checkout = await responseData(
    await request('POST', '/api/v1/checkouts', {
      holdId,
      items: [],
      contact: { name: customer.fullName, email: customer.email },
      expectedTotal,
    })
  );
  checkoutPath = `/api/v1/checkouts/${checkout.id}`;
  const simulation = await request('POST', `${checkoutPath}/payment`, { outcome: 'succeeded' });
  expect([200, 202]).toContain(simulation.status());
  let settled;
  await expect
    .poll(
      async () => {
        settled = await responseData(await request('GET', checkoutPath));
        return settled.status;
      },
      { timeout: 15000 }
    )
    .toBe('succeeded');
  expect(settled.total).toBe(expectedTotal);
  expect(Boolean(settled.bookingCode?.match(/^[A-Za-z0-9_-]{22,64}$/))).toBe(true);
  const record = await findBooking(settled.bookingCode);
  return {
    id: record.id,
    bookingCode: settled.bookingCode,
    status: 'paid',
    totalAmount: expectedTotal,
    showtime: {
      id: showtime.id,
      movieTitle: showtime.movieTitle,
      cinemaName: showtime.cinemaName,
      screenName: showtime.roomName,
      startsAt: showtime.startsAt,
    },
  };
}
