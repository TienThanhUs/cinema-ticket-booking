import { expect, test } from '@playwright/test';

// The checkout CI overlay uses fixture holds instead of the real booking adapter.
test.skip(process.env.E2E_REAL_BOOKINGS !== '1', 'Requires the standard seeded Compose stack');
test.describe.configure({ timeout: 60_000 });
test.beforeAll(({ baseURL }) => {
  if (!['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname)) {
    throw new Error('Run cancellation tests only on the local demo stack');
  }
});

const showtime = '11111111-1111-4111-8111-111111111102';
const seatsUrl = '/showtimes/' + showtime + '/seats';
const seat = (page, code) => page.getByRole('gridcell', { name: new RegExp('^Ghế ' + code + ',') });

async function payForSeats(page, codes) {
  await page.goto(seatsUrl);
  for (const code of codes) await seat(page, code).click();
  await page.getByRole('button', { name: 'Giữ ghế', exact: true }).click();
  await page.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();
  await page.getByLabel('Họ và tên').fill('Khách kiểm thử');
  await page.getByLabel('Email').fill('guest@example.test');
  await page.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();
  await page.getByRole('button', { name: 'Thanh toán giả lập' }).click();
  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible({
    timeout: 30_000,
  });
  const code = await page.getByTestId('booking-code-result').textContent();
  expect(code).toMatch(/^[A-Za-z0-9_-]{22,64}$/);
  return code;
}

async function lookup(page, code, expectedStatus = 'Vé đã xác nhận') {
  await page.goto('/booking-lookup');
  await page.getByLabel('Mã đặt chỗ').fill(code);
  const response = page.waitForResponse((res) => res.url().endsWith('/api/v1/bookings/lookup'));
  await page.getByRole('button', { name: 'Tra cứu', exact: true }).click();
  const result = await response;
  expect(result.status()).toBe(200);
  await expect(page.getByRole('heading', { name: expectedStatus, exact: true })).toBeVisible();
  return (await result.json()).data;
}

async function confirmCancellation(page, label) {
  await page.getByRole('button', { name: label, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Xác nhận hủy' }).click();
  await expect(dialog).toBeHidden();
}

async function verifySeatRelease(page, codes) {
  await page.goto(seatsUrl);
  for (const code of codes) {
    await expect(seat(page, code)).toBeEnabled();
    await expect(seat(page, code)).toHaveAccessibleName(/, Trống$/);
  }
}

test('customer cancels a paid booking from Profile and sees the new status', async ({ page }) => {
  if (!process.env.E2E_CUSTOMER_PASSWORD)
    throw new Error('Set E2E_CUSTOMER_PASSWORD for the seed user');
  await page.goto('/login');
  await page.locator('#login-email').fill('customer@cinema.vn');
  await page.locator('#login-password').fill(process.env.E2E_CUSTOMER_PASSWORD);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL('/');
  const codes = ['A3', 'A4'];
  const code = await payForSeats(page, codes);
  await page.locator('a[href="/profile"]:visible').first().click();
  const order = page.getByRole('listitem').filter({ hasText: code });
  await expect(order.getByText('Đã thanh toán')).toBeVisible();
  await order.getByRole('link', { name: /Xem chi tiết vé/ }).click();
  await confirmCancellation(page, 'Hủy đặt chỗ');
  await expect(page.getByRole('button', { name: 'Hủy đặt chỗ' })).toBeDisabled();
  await page.goBack();
  await expect(order.getByText('Đã hủy', { exact: true })).toBeVisible();
  await verifySeatRelease(page, codes);
});

test('guest cancellation requires the original checkout session and releases seats', async ({
  page,
  browser,
}) => {
  const codes = ['B1', 'B2'];
  const code = await payForSeats(page, codes);
  const stranger = await browser.newPage({ baseURL: page.url() });
  try {
    const ticket = await lookup(stranger, code);
    expect(ticket).not.toHaveProperty('cancellation');
    expect(ticket.maskedEmail).toBe('g***@example.test');
    await expect(stranger.getByRole('button', { name: 'Hủy vé' })).toHaveCount(0);
  } finally {
    await stranger.close();
  }
  const ticket = await lookup(page, code);
  expect(ticket.cancellation.bookingId).toBeTruthy();
  await page.getByRole('button', { name: 'Hủy vé', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Giữ lại vé' }).click();
  await expect(page.getByRole('heading', { name: 'Vé đã xác nhận' })).toBeVisible();
  await confirmCancellation(page, 'Hủy vé');
  await expect(page.getByRole('heading', { name: 'Đã hủy', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hủy vé' })).toHaveCount(0);
  const after = await lookup(page, code, 'Đã hủy');
  expect(after).not.toHaveProperty('cancellation');
  await verifySeatRelease(page, codes);
});
