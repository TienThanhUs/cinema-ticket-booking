import { expect } from '@playwright/test';
import { formatCurrency, formatDateTime } from '../../shared/src/utils/format.js';
import { customerRequest, historyPath, payForHistoryTicket } from '../helpers/history-booking.js';
import { test } from '../helpers/test-data.js';

const loginPath = '/api/v1/auth/login';

test.skip(
  process.env.E2E_REAL_BOOKINGS !== '1',
  'Requires a standard isolated Compose stack with real bookings'
);
test.use({ screenshot: 'off', trace: 'off', video: 'off' });
test.beforeAll(({ baseURL }) => {
  const { hostname } = new URL(baseURL);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
    throw new Error('Run the booking-history test only on a local isolated stack.');
  }
});

function apiResponse(page, method, path) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === method && new URL(response.url()).pathname === path,
    { timeout: 10000 }
  );
}

async function submitLogin(page, { email, password }) {
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill(email);
  try {
    try {
      await page.locator('#login-password').fill(password, { timeout: 4000 });
    } catch {
      throw new Error('Could not fill the login password.');
    }
    const [response] = await Promise.all([
      apiResponse(page, 'POST', loginPath),
      page
        .locator('form')
        .getByRole('button', { name: 'Đăng nhập', exact: true })
        .click({ timeout: 5000 }),
    ]);
    return response;
  } finally {
    await page.evaluate(() => {
      const field = globalThis.document.getElementById('login-password');
      if (field) field.value = '';
    });
  }
}

async function ownerSession(login, account) {
  expect(login.status()).toBe(200);
  const {
    data: { user, accessToken },
  } = await login.json();
  expect(user).toMatchObject({
    id: account.user.id,
    email: account.credentials.email,
    role: 'customer',
  });
  expect(typeof accessToken === 'string' && accessToken.length > 0).toBe(true);
  return accessToken;
}

async function assertDetail(page, booking, account, unitPrice) {
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { name: 'Chi tiết đơn đặt chỗ', exact: true })
  ).toBeVisible();
  for (const text of [
    booking.bookingCode,
    booking.showtime.movieTitle,
    `${booking.showtime.cinemaName} • ${booking.showtime.screenName}`,
    `Suất chiếu: ${formatDateTime(booking.showtime.startsAt)}`,
    account.user.fullName,
    account.user.email,
    'A1, A2',
    formatCurrency(unitPrice * 2),
    'Đã thanh toán',
  ]) {
    await expect(main.getByText(text, { exact: true })).toBeVisible();
  }
}

test('customer logs in and can open only their own paid ticket from booking history', async ({
  page,
  browser,
  request: guest,
  baseURL,
  testData,
}) => {
  const fixture = await testData.createHistoryShowtime();
  const owner = await testData.createHistoryCustomer();
  expect(owner.user).toMatchObject({ role: 'customer', emailVerifiedAt: expect.any(String) });
  await page.goto('/profile');
  await expect(page).toHaveURL('/login');
  await page.goto('/login');
  const rejected = await submitLogin(page, {
    ...owner.credentials,
    password: 'intentionally-invalid',
  });
  expect(rejected.status()).toBe(401);
  expect(Boolean(await rejected.headerValue('set-cookie'))).toBe(false);
  await expect(page.getByRole('alert')).toHaveText('Email hoặc mật khẩu không chính xác.');
  expect(await page.locator('#login-password').evaluate((field) => field.value === '')).toBe(true);
  await expect(page).toHaveURL('/login');
  const login = await submitLogin(page, owner.credentials);
  const token = await ownerSession(login, owner);
  await expect(page).toHaveURL('/');

  const origin = new URL(baseURL).origin;
  const pay = customerRequest(page.context(), token, origin);
  const booking = await payForHistoryTicket(fixture, owner.user, pay);
  const detailPath = `/bookings/${booking.id}`;
  const detailApi = `/api/v1${detailPath}`;
  const historyResponse = apiResponse(page, 'GET', historyPath);
  await page.getByRole('link', { name: owner.user.fullName, exact: true }).click();
  await expect(page).toHaveURL('/profile');
  await expect(page.getByRole('heading', { name: 'Hồ sơ của tôi', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByText('customer', { exact: true })).toBeVisible();
  const historyResult = await historyResponse;
  expect(historyResult.status()).toBe(200);
  const { data: items, meta } = await historyResult.json();
  expect(meta).toMatchObject({ page: 1, total: 1 });
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject(booking);

  const history = page.getByRole('region', { name: 'Lịch sử đặt vé' });
  const row = history.getByRole('listitem');
  await expect(row).toHaveCount(1);
  for (const text of [
    `Mã đặt vé ${booking.bookingCode}`,
    booking.showtime.movieTitle,
    `${booking.showtime.cinemaName} · ${booking.showtime.screenName}`,
    formatDateTime(booking.showtime.startsAt),
    formatCurrency(booking.totalAmount),
    'Đã thanh toán',
  ]) {
    await expect(row.getByText(text, { exact: true })).toBeVisible();
  }
  const detailLink = row.getByRole('link', {
    name: `Xem chi tiết vé ${booking.bookingCode}`,
    exact: true,
  });
  await expect(detailLink).toHaveAttribute('href', detailPath);
  await detailLink.click();
  await expect(page).toHaveURL(detailPath);
  await assertDetail(page, booking, owner, fixture.unitPrice);
  const freshDetail = apiResponse(page, 'GET', detailApi);
  await page.reload();
  const detailResult = await freshDetail;
  expect(detailResult.status()).toBe(200);
  expect((await detailResult.json()).data).toMatchObject({
    ...booking,
    customerName: owner.user.fullName,
    customerEmail: owner.user.email,
    showtimeId: fixture.showtime.id,
    paidAt: expect.any(String),
    cancelledAt: null,
    seats: [
      { seatCode: 'A1', seatType: 'standard', unitPrice: fixture.unitPrice },
      { seatCode: 'A2', seatType: 'standard', unitPrice: fixture.unitPrice },
    ],
  });
  await assertDetail(page, booking, owner, fixture.unitPrice);

  for (const path of [historyPath, detailApi]) {
    const denied = await guest.get(path);
    expect(denied.status()).toBe(401);
    expect(Boolean((await denied.json()).data)).toBe(false);
  }
  const stranger = await testData.createHistoryCustomer();
  const otherContext = await browser.newContext({ baseURL: origin });
  try {
    const other = await otherContext.newPage();
    await other.goto('/login');
    await ownerSession(await submitLogin(other, stranger.credentials), stranger);
    await expect(other).toHaveURL('/');
    const otherHistory = apiResponse(other, 'GET', historyPath);
    await other.goto('/profile');
    const empty = await otherHistory;
    expect(empty.status()).toBe(200);
    expect((await empty.json()).data).toEqual([]);
    await expect(other.getByRole('region', { name: 'Lịch sử đặt vé' })).toContainText(
      'Bạn chưa có vé nào.'
    );
    const otherDetail = apiResponse(other, 'GET', detailApi);
    await other.goto(detailPath);
    const denied = await otherDetail;
    expect(denied.status()).toBe(404);
    expect(Boolean((await denied.json()).data)).toBe(false);
    await expect(other.getByRole('alert')).toContainText('Không tìm thấy đơn đặt chỗ');
    await expect(other.getByText(booking.bookingCode, { exact: true })).toHaveCount(0);
  } finally {
    await otherContext.close();
  }
});
