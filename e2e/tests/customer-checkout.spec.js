import { expect } from '@playwright/test';
import { formatCurrency } from '../../shared/src/utils/format.js';
import { customerRequest, historyPath } from '../helpers/history-booking.js';
import { responseData, test } from '../helpers/test-data.js';

const holdsPath = '/api/v1/seat-holds';
const checkoutsPath = '/api/v1/checkouts';
const settleTimeout = 20_000;

test.skip(process.env.E2E_REAL_BOOKINGS !== '1', 'Requires a standard isolated Compose stack');
test.use({ screenshot: 'off', trace: 'off', video: 'off' });
test.describe.configure({ timeout: 60_000 });

function localOrigin(value) {
  const url = new URL(value);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.href !== `${url.origin}/`
  ) {
    throw new Error('Run checkout only with local app and Mailpit HTTP origins.');
  }
  return url.origin;
}

async function captureResponse(page, method, path, action) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (result) => result.request().method() === method && new URL(result.url()).pathname === path,
      { timeout: 10_000 }
    ),
    action(),
  ]);
  return response;
}

async function signIn(page, { credentials, user }) {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill(credentials.email);
  const password = page.locator('#login-password');
  let login;
  try {
    try {
      await password.fill(credentials.password, { timeout: 4000 });
    } catch {
      throw new Error('Could not fill the login password.');
    }
    login = await captureResponse(page, 'POST', '/api/v1/auth/login', () =>
      page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    );
  } finally {
    await page.evaluate(() => {
      const field = globalThis.document.getElementById('login-password');
      if (field) field.value = '';
    });
  }
  expect(login.status()).toBe(200);
  const session = await responseData(login);
  expect(session.user).toMatchObject({ id: user.id, role: 'customer', email: user.email });
  expect(Boolean(session.accessToken)).toBe(true);
  await expect(page).toHaveURL('/');
  return session.accessToken;
}

test('signed-in customer pays for selected seats and receives their ticket', async ({
  page,
  request,
  baseURL,
  testData,
}) => {
  const origin = localOrigin(baseURL);
  const mailpit = localOrigin(process.env.MAILPIT_URL ?? 'http://localhost:8025');
  const fixtureOptions = { namespaceSuffix: '-task13' };
  const { movie, showtime, unitPrice, beforeTeardown } =
    await testData.createHistoryShowtime(fixtureOptions);
  const account = await testData.createHistoryCustomer(fixtureOptions);
  const token = await signIn(page, account);
  const owner = customerRequest(page.context(), token, origin);
  const contact = { name: account.user.fullName, email: account.user.email };
  const seatPage = `/showtimes/${showtime.id}/seats`;
  const mapPath = `/api/v1${seatPage}`;

  async function findBooking(bookingCode) {
    const history = await responseData(await owner('GET', historyPath));
    const matches = history.filter(
      (row) => row.bookingCode === bookingCode && row.showtime.id === showtime.id
    );
    expect(matches).toHaveLength(1);
    return matches[0];
  }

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
  const seatCodes = ['A1', 'A2'];
  expect(map.seats.map(({ seatCode, price, status }) => ({ seatCode, price, status }))).toEqual(
    seatCodes.map((seatCode) => ({ seatCode, price: unitPrice, status: 'available' }))
  );
  const seatIds = map.seats.map(({ id }) => id);
  const total = unitPrice * seatCodes.length;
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
  const { holdId } = hold;
  let checkoutPath = null;
  beforeTeardown(async () => {
    let checkout;
    if (checkoutPath) {
      await expect
        .poll(
          async () => {
            checkout = await responseData(await owner('GET', checkoutPath));
            return checkout.status;
          },
          { timeout: settleTimeout }
        )
        .not.toBe('pending');
    }
    if (checkout?.status === 'succeeded') {
      const booking = await findBooking(checkout.bookingCode);
      const bookingPath = `/api/v1/bookings/${booking.id}`;
      await owner('POST', `${bookingPath}/cancel`, { reason: 'Task 13 E2E cleanup' });
      expect(await responseData(await owner('GET', bookingPath))).toMatchObject({
        id: booking.id,
        status: 'cancelled',
      });
    } else if (!checkout || checkout.status === 'ready' || checkout.status === 'expired') {
      await owner('DELETE', `${holdsPath}/${holdId}`, undefined, 409);
    }
    const { seats } = await responseData(await owner('GET', mapPath));
    expect(seats.map(({ status }) => status)).toEqual(['available', 'available']);
  });
  expect(holdResponse.request().postDataJSON()).toEqual({ showtimeId: showtime.id, seatIds });
  expect(hold.showtimeId).toBe(showtime.id);
  expect(hold.totalAmount).toBe(total);
  expect(hold.seats.map(({ id, seatCode }) => [id, seatCode])).toEqual(
    seatIds.map((id, index) => [id, seatCodes[index]])
  );

  const holdDetailsResponse = await captureResponse(
    page,
    'GET',
    `/api/v1/checkout-holds/${holdId}`,
    () => page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }).click()
  );
  expect(holdDetailsResponse.status()).toBe(200);
  const holdDetails = {
    movieTitle: movie.title,
    cinemaName: showtime.cinemaName,
    startsAt: showtime.startsAt,
    expiresAt: hold.expiresAt,
    seats: seatCodes,
    ticketTotal: total,
  };
  expect(await responseData(holdDetailsResponse)).toEqual(holdDetails);
  await expect(page).toHaveURL(`/checkout?holdId=${holdId}`);
  const recipientName = page.getByLabel('Họ và tên');
  const recipientEmail = page.getByLabel('Email nhận vé');
  await expect(recipientEmail).toBeVisible();
  if (await recipientEmail.isEditable()) {
    await recipientName.fill(contact.name);
    await recipientEmail.fill(contact.email);
  }
  await expect(recipientName).toHaveValue(contact.name);
  await expect(recipientEmail).toHaveValue(contact.email);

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
  await expect(page.getByRole('heading', { name: 'Chờ thanh toán' })).toBeVisible();

  const payment = await captureResponse(page, 'POST', `${checkoutPath}/payment`, () =>
    page.getByRole('button', { name: 'Thanh toán giả lập', exact: true }).click()
  );
  expect(payment.status()).toBe(202);
  expect(payment.request().postDataJSON()).toEqual({ outcome: 'succeeded' });
  expect(await responseData(payment)).toMatchObject({ id: checkout.id, status: 'pending', total });
  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible({
    timeout: settleTimeout,
  });

  const settled = await responseData(await owner('GET', checkoutPath));
  expect(settled).toMatchObject({ id: checkout.id, status: 'succeeded', hold: holdDetails, total });
  expect(settled.bookingCode).toMatch(/^[A-Za-z0-9_-]{22,64}$/);
  const result = page.getByRole('main');
  await expect(result.getByTestId('booking-code-result')).toHaveText(settled.bookingCode);
  await expect(result.getByText(`Tổng ${formatCurrency(total)}`, { exact: true })).toBeVisible();

  const booking = await findBooking(settled.bookingCode);
  expect(booking).toMatchObject({ status: 'paid', totalAmount: total });
  const detail = await responseData(await owner('GET', `/api/v1/bookings/${booking.id}`));
  expect(detail).toMatchObject({
    id: booking.id,
    bookingCode: settled.bookingCode,
    status: 'paid',
    paidAt: expect.any(String),
    showtimeId: showtime.id,
    showtime: { id: showtime.id, movieTitle: movie.title, startsAt: showtime.startsAt },
    totalAmount: total,
    customerName: contact.name,
    customerEmail: contact.email,
    seats: seatCodes.map((seatCode) => ({ seatCode, seatType: 'standard', unitPrice })),
  });

  await expect
    .poll(
      async () => {
        const inbox = await request.get(`${mailpit}/api/v1/search`, {
          params: { query: `to:${contact.email}` },
          maxRedirects: 0,
          timeout: 4000,
        });
        expect(inbox.status()).toBe(200);
        const { messages } = await inbox.json();
        return messages
          .filter(({ Subject }) => Subject === `Vé xem phim ${settled.bookingCode}`)
          .map(({ To }) => To.map(({ Address }) => Address));
      },
      { timeout: settleTimeout }
    )
    .toEqual([[contact.email]]);
});
