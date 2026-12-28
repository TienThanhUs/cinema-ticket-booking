import { expect } from '@playwright/test';
import { formatCurrency, formatDateTime } from '../../shared/src/utils/format.js';
import { captureResponse, expectTicketEmail, localOrigin } from '../helpers/checkout.js';
import { apiRequest, responseData, test } from '../helpers/test-data.js';

const holdsPath = '/api/v1/seat-holds';
const checkoutsPath = '/api/v1/checkouts';
const lookupPath = '/api/v1/bookings/lookup';
const settleTimeout = 20_000;
const maskedEmail = 's***@example.test';

test.skip(process.env.E2E_REAL_BOOKINGS !== '1', 'Requires a standard isolated Compose stack');
test.use({ screenshot: 'off', trace: 'off', video: 'off' });
test.describe.configure({ timeout: 60_000 });

async function lookUpTicket(page, code, email) {
  await expect(page).toHaveURL('/booking-lookup');
  await page.getByLabel('Mã đặt chỗ').fill(code);
  const lookup = await captureResponse(page, 'POST', lookupPath, () =>
    page.getByRole('button', { name: 'Tra cứu', exact: true }).click()
  );
  expect(lookup.status()).toBe(200);
  expect(lookup.request().postDataJSON()).toEqual({ code });
  const ticket = await responseData(lookup);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Vé đã xác nhận', exact: true })).toBeVisible();
  await expect(
    main.getByText(`${ticket.movieTitle} · ${ticket.cinemaName}`, { exact: true })
  ).toBeVisible();
  await expect(
    main.getByText(`${formatDateTime(ticket.startsAt)} · Ghế ${ticket.seats.join(', ')}`, {
      exact: true,
    })
  ).toBeVisible();
  await expect(main.getByText(`Email nhận vé ${maskedEmail}`, { exact: true })).toBeVisible();
  await expect(main.getByText(email, { exact: false })).toHaveCount(0);
  return ticket;
}

test('guest pays and looks up the ticket, with private access tied to the original session', async ({
  page,
  browser,
  request,
  baseURL,
  testData,
}) => {
  const origin = localOrigin(baseURL);
  const mailpit = localOrigin(process.env.MAILPIT_URL ?? 'http://localhost:8025');
  const { showtime, movie, unitPrice, beforeTeardown } = await testData.createHistoryShowtime({
    namespaceSuffix: '-task14',
  });
  const contact = {
    name: 'Khách kiểm thử Task 14',
    email: `synthetic-${showtime.id}@example.test`,
  };
  const context = page.context();
  const sessionRequest = (method, path, data) =>
    apiRequest(context, method, path, { headers: { origin }, data });
  const seatPage = `/showtimes/${showtime.id}/seats`;
  const mapPath = `/api/v1${seatPage}`;
  const seatCodes = ['A1', 'A2'];
  const total = unitPrice * seatCodes.length;
  const mapResponse = await captureResponse(page, 'GET', mapPath, () => page.goto(seatPage));
  expect(mapResponse.status()).toBe(200);
  const map = await responseData(mapResponse);
  expect(map.showtime).toMatchObject({
    id: showtime.id,
    movieTitle: movie.title,
    startsAt: showtime.startsAt,
    status: 'on_sale',
  });
  expect(Date.parse(showtime.startsAt)).toBeGreaterThan(Date.now());
  expect(map.seats.map(({ seatCode, price, status }) => ({ seatCode, price, status }))).toEqual(
    seatCodes.map((seatCode) => ({ seatCode, price: unitPrice, status: 'available' }))
  );
  const seatIds = map.seats.map(({ id }) => id);
  const grid = page.getByRole('grid', { name: 'Lưới ghế ngồi' });
  for (const code of seatCodes) {
    const seat = grid.getByRole('gridcell', { name: new RegExp(`^Ghế ${code},`) });
    await seat.click();
    await expect(seat).toHaveAttribute('aria-selected', 'true');
  }

  const holdResponse = await captureResponse(page, 'POST', holdsPath, () =>
    page.getByRole('button', { name: 'Giữ ghế', exact: true }).click()
  );
  expect(holdResponse.status()).toBe(201);
  const hold = await responseData(holdResponse);
  const { holdId, holdToken } = hold;
  const bookingDetails = async (path) =>
    responseData(
      await apiRequest(context, 'GET', path, { headers: { 'x-guest-token': holdToken } })
    );
  let checkoutPath = null;
  let bookingId = null;

  beforeTeardown(async () => {
    let checkout;
    if (checkoutPath) {
      await expect
        .poll(
          async () => {
            checkout = await responseData(await sessionRequest('GET', checkoutPath));
            return checkout.status;
          },
          { timeout: settleTimeout }
        )
        .not.toBe('pending');
    }
    if (checkout?.status === 'succeeded') {
      if (!bookingId) {
        const ticket = await responseData(
          await sessionRequest('POST', lookupPath, { code: checkout.bookingCode })
        );
        bookingId = ticket.cancellation.bookingId;
      }
      const path = `/api/v1/bookings/${bookingId}`;
      expect(await bookingDetails(path)).toMatchObject({
        id: bookingId,
        bookingCode: checkout.bookingCode,
        showtimeId: showtime.id,
      });
      await sessionRequest('POST', `${path}/cancel`, { reason: 'Task 14 E2E cleanup' });
      expect(await bookingDetails(path)).toMatchObject({ id: bookingId, status: 'cancelled' });
    } else if (!checkout || checkout.status === 'ready' || checkout.status === 'expired') {
      await apiRequest(
        context,
        'DELETE',
        `${holdsPath}/${holdId}`,
        { headers: { 'x-hold-token': holdToken } },
        409
      );
    }
    const { seats } = await responseData(await sessionRequest('GET', mapPath));
    expect(seats.map(({ id, status }) => ({ id, status }))).toEqual(
      seatIds.map((id) => ({ id, status: 'available' }))
    );
  });

  expect(holdResponse.request().postDataJSON()).toEqual({ showtimeId: showtime.id, seatIds });
  expect(hold).toMatchObject({ showtimeId: showtime.id, totalAmount: total });
  expect(hold.seats.map(({ id, seatCode, price }) => ({ id, seatCode, price }))).toEqual(
    seatIds.map((id, index) => ({ id, seatCode: seatCodes[index], price: unitPrice }))
  );
  const cookie = (await context.cookies(`${origin}/api/v1`)).find(
    ({ name }) => name === 'cinema_guest'
  );
  expect(Boolean(cookie?.httpOnly && cookie.value === holdToken)).toBe(true);

  const holdDetailsResponse = await captureResponse(
    page,
    'GET',
    `/api/v1/checkout-holds/${holdId}`,
    () => page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }).click()
  );
  const ticketInfo = {
    movieTitle: movie.title,
    cinemaName: showtime.cinemaName,
    startsAt: showtime.startsAt,
    seats: seatCodes,
  };
  const holdDetails = { ...ticketInfo, expiresAt: hold.expiresAt, ticketTotal: total };
  expect(holdDetailsResponse.status()).toBe(200);
  expect(await holdDetailsResponse.json()).toEqual({ data: holdDetails, contact: null });
  await expect(page).toHaveURL(`/checkout?holdId=${holdId}`);
  await page.getByLabel('Họ và tên').fill(contact.name);
  await page.getByLabel('Email nhận vé').fill(contact.email);

  const checkoutResponse = await captureResponse(page, 'POST', checkoutsPath, () =>
    page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }).click()
  );
  expect(checkoutResponse.status()).toBe(201);
  const checkout = await responseData(checkoutResponse);
  checkoutPath = `${checkoutsPath}/${checkout.id}`;
  expect(checkoutResponse.request().postDataJSON()).toEqual({
    holdId,
    contact,
    expectedTotal: total,
    items: [],
  });
  expect(checkout).toMatchObject({ status: 'ready', hold: holdDetails, total, items: [] });
  await expect(page).toHaveURL(`/checkout/${checkout.id}/result`);

  const payment = await captureResponse(page, 'POST', `${checkoutPath}/payment`, () =>
    page.getByRole('button', { name: 'Thanh toán giả lập', exact: true }).click()
  );
  expect(payment.status()).toBe(202);
  expect(payment.request().postDataJSON()).toEqual({ outcome: 'succeeded' });
  expect(await responseData(payment)).toMatchObject({ id: checkout.id, status: 'pending', total });
  for (const response of [holdResponse, checkoutResponse, payment]) {
    expect(await response.request().headerValue('authorization')).toBeNull();
  }
  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible({
    timeout: settleTimeout,
  });
  const paid = await responseData(await sessionRequest('GET', checkoutPath));
  expect(paid).toMatchObject({ id: checkout.id, status: 'succeeded', hold: holdDetails, total });
  expect(paid.bookingCode).toMatch(/^[A-Za-z0-9_-]{22,64}$/);
  const result = page.getByRole('main');
  await expect(result.getByTestId('booking-code-result')).toHaveText(paid.bookingCode);
  await expect(result.getByText(`Tổng ${formatCurrency(total)}`, { exact: true })).toBeVisible();

  await result.getByRole('link', { name: 'Tra cứu vé', exact: true }).click();
  const ownerTicket = await lookUpTicket(page, paid.bookingCode, contact.email);
  bookingId = ownerTicket.cancellation?.bookingId;
  expect(bookingId).toMatch(/^[\da-f-]{36}$/i);
  const publicTicket = { ...ticketInfo, status: 'confirmed', maskedEmail };
  expect(ownerTicket).toEqual({ ...publicTicket, cancellation: { bookingId } });
  await expect(page.getByRole('button', { name: 'Hủy vé', exact: true })).toBeVisible();
  const bookingPath = `/api/v1/bookings/${bookingId}`;
  expect(await bookingDetails(bookingPath)).toMatchObject({
    id: bookingId,
    bookingCode: paid.bookingCode,
    status: 'paid',
    paidAt: expect.any(String),
    showtimeId: showtime.id,
    totalAmount: total,
    customerName: contact.name,
    customerEmail: contact.email,
    seats: seatCodes.map((seatCode) => ({ seatCode, seatType: 'standard', unitPrice })),
  });

  const unrelated = await browser.newContext({ baseURL: origin });
  try {
    const stranger = await unrelated.newPage();
    await stranger.goto('/booking-lookup');
    expect(await lookUpTicket(stranger, paid.bookingCode, contact.email)).toEqual(publicTicket);
    await expect(stranger.getByRole('button', { name: 'Hủy vé', exact: true })).toHaveCount(0);
    for (const [path, status] of [
      [bookingPath, 401],
      [checkoutPath, 404],
    ]) {
      const response = await unrelated.request.get(path);
      expect(response.status()).toBe(status);
      expect(await response.json()).not.toHaveProperty('data');
    }
  } finally {
    await unrelated.close();
  }
  await test.step('Verify the delivered ticket email and booking QR', () =>
    expectTicketEmail(
      request,
      mailpit,
      { bookingCode: paid.bookingCode, contact, hold: holdDetails },
      settleTimeout
    ));
});
