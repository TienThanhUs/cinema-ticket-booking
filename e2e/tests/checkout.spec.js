import { createHash, randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { expect, test } from '@playwright/test';

async function checkout(page, login = 'guest') {
  const response = await page.request.post('/api/v1/_fixtures/holds', { data: { login } });
  expect(response.ok()).toBe(true);
  const { id } = await response.json();
  await page.goto('/checkout?holdId=' + id);
  await expect(page.getByRole('heading', { name: 'Đặt vé', exact: true })).toBeVisible();
}

async function ticketEmail(request, code) {
  const mailpit = process.env.MAILPIT_URL ?? 'http://localhost:8025';
  let messageId;
  await expect
    .poll(
      async () => {
        const messages = await request.get(mailpit + '/api/v1/messages');
        const matches = (await messages.json()).messages.filter((message) =>
          message.Subject.includes(code)
        );
        messageId = matches[0]?.ID;
        return matches.length;
      },
      { timeout: 12_000 }
    )
    .toBe(1);
  const message = await request.get(mailpit + '/api/v1/message/' + messageId);
  return message.json();
}

test('guest pays, refreshes the result, looks up the ticket, and receives one email', async ({
  page,
  request,
}) => {
  await checkout(page);
  await page.getByRole('spinbutton', { name: 'Số lượng Bắp rang bơ' }).fill('2');
  await page.getByLabel('Họ và tên').fill('Khách vãng lai');
  await page
    .getByRole('textbox', { name: 'Email nhận vé', exact: true })
    .fill('guest@example.test');
  await page.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();
  await page.getByRole('button', { name: 'Thanh toán giả lập' }).click();
  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible();
  const code = await page.getByTestId('booking-code-result').textContent();
  await page.reload();
  await expect(page.getByText(code, { exact: true })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Tra cứu vé' }).click();
  await page.getByLabel('Mã đặt chỗ').fill(code);
  const lookupResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/bookings/lookup') && response.request().method() === 'POST'
  );
  await page.getByRole('button', { name: 'Tra cứu' }).click();
  const lookupPayload = await (await lookupResponse).json();
  expect(JSON.stringify(lookupPayload)).not.toContain('guest@example.test');
  expect(JSON.stringify(lookupPayload)).not.toContain('Khách vãng lai');
  await expect(page.getByRole('heading', { name: 'Vé đã xác nhận' })).toBeVisible();
  await expect(page.getByText('g***@example.test')).toBeVisible();
  const email = await ticketEmail(request, code);
  expect(email.To.map(({ Address }) => Address)).toEqual(['guest@example.test']);
  expect(email.Text).toContain(code);
  const qrChecksum = createHash('sha256')
    .update(await QRCode.toBuffer(code))
    .digest('hex');
  expect(email.Attachments).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        FileName: 'ticket-qr.png',
        ContentType: 'image/png',
        Checksums: expect.objectContaining({ SHA256: qrChecksum }),
      }),
    ])
  );
});

test('signed-in customer has prefilled contact and completes checkout', async ({
  page,
  request,
}) => {
  await checkout(page, 'customer');
  const recipient = page.getByRole('textbox', { name: 'Email nhận vé', exact: true });
  await expect(recipient).toHaveValue('customer@example.test');
  await expect(recipient).not.toBeEditable();
  await page.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();
  await page.getByRole('button', { name: 'Thanh toán giả lập' }).click();
  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible();
  const code = await page.getByTestId('booking-code-result').textContent();
  const email = await ticketEmail(request, code);
  expect(email.To.map(({ Address }) => Address)).toEqual(['customer@example.test']);
});

test('failed simulation displays the failure and a route back to seat selection', async ({
  page,
}) => {
  await checkout(page);
  await page.getByLabel('Họ và tên').fill('Khách dùng để kiểm thử');
  await page
    .getByRole('textbox', { name: 'Email nhận vé', exact: true })
    .fill('failure@example.test');
  await page.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();
  await page.getByRole('button', { name: 'Giả lập thất bại' }).click();
  await expect(page.getByRole('heading', { name: 'Thanh toán thất bại' })).toBeVisible();
  await page.getByRole('link', { name: 'Chọn lại ghế' }).click();
  await expect(page.getByRole('heading', { name: 'Demo đặt vé và thanh toán' })).toBeVisible();
});

test('checkout layout stays within the viewport at all three required widths', async ({
  page,
}, info) => {
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    await checkout(page);
    await expect(page.getByRole('heading', { name: 'Tóm tắt đặt chỗ' })).toBeVisible();
    const layout = await page.locator('html').evaluate((element) => element.scrollWidth);
    expect(layout).toBeLessThanOrEqual(width);
    const file = info.outputPath('checkout-' + width + '.png');
    await page.screenshot({ path: file, fullPage: true });
    await info.attach('checkout-' + width, { path: file, contentType: 'image/png' });
  }
});

test('admin creates a concession and takes it off sale', async ({ page }) => {
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          accessToken: 'checkout-test-admin',
          user: { id: 'test-admin', role: 'admin', fullName: 'Quản trị kiểm thử' },
        },
      }),
    })
  );
  await page.goto('/demo/checkout');
  await page.getByRole('button', { name: 'Mở quản trị bắp nước' }).click();
  const name = 'AAA kiểm thử ' + Date.now();
  await page.getByRole('button', { name: 'Thêm món' }).click();
  await page.getByLabel('Tên món').fill(name);
  await page.getByLabel('Giá (VND)').fill('25000');
  await page.getByRole('button', { name: 'Lưu món' }).click();
  const row = page.getByRole('row').filter({ hasText: name });
  await expect(row).toContainText('Đang bán');
  await row.getByRole('button', { name: 'Ngừng bán ' + name }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ngừng bán' }).click();
  await expect(row).toContainText('Ngừng bán');
});

test('the browser demo starts checkout and switches from a sample account to guest', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Thử demo đặt vé' }).click();
  await expect(page.getByRole('heading', { name: 'Demo đặt vé và thanh toán' })).toBeVisible();
  const screenshot = info.outputPath('checkout-demo.png');
  await page.screenshot({ path: screenshot, fullPage: true });
  await info.attach('checkout-demo', { path: screenshot, contentType: 'image/png' });
  await page.getByRole('button', { name: 'Đặt vé với tài khoản mẫu' }).click();
  const recipient = page.getByRole('textbox', { name: 'Email nhận vé', exact: true });
  await expect(recipient).toHaveValue('customer@example.test');
  await page.getByLabel('Họ và tên').focus();
  await expect(page.getByLabel('Họ và tên')).toBeFocused();

  await page.goto('/demo/checkout');
  await page.getByRole('button', { name: 'Đặt vé không cần tài khoản' }).click();
  await expect(recipient).toHaveValue('');
  await expect(recipient).toBeEditable();
  await expect(page.getByRole('heading', { name: 'Tóm tắt đặt chỗ' })).toBeVisible();
});

async function openStaffCheckin(page, accessToken) {
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          accessToken,
          user: { id: 'test-staff', role: 'staff', fullName: 'Nhân viên kiểm thử' },
        },
      }),
    })
  );
  await page.goto('/admin/checkin');
}

test('staff check-in accepts a paid booking code once', async ({ page, request }) => {
  const fixture = await request.post('/api/v1/_fixtures/checkin-ticket');
  expect(fixture.ok()).toBe(true);
  const { bookingCode, accessToken } = await fixture.json();
  await openStaffCheckin(page, accessToken);
  await page.getByLabel('Mã đặt chỗ từ vé hoặc mã QR').fill(bookingCode);
  await page.getByRole('button', { name: 'Xác nhận soát vé' }).click();
  await expect(page.getByRole('heading', { name: 'Soát vé thành công' })).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận soát vé' }).click();
  await expect(page.getByText('Vé đã được soát')).toBeVisible();
});

test('staff check-in rejects unknown and cancelled tickets', async ({ page, request }) => {
  const fixture = await request.post('/api/v1/_fixtures/checkin-ticket', {
    data: { status: 'cancelled' },
  });
  expect(fixture.ok()).toBe(true);
  const { bookingCode, accessToken } = await fixture.json();
  await openStaffCheckin(page, accessToken);
  const input = page.getByLabel('Mã đặt chỗ từ vé hoặc mã QR');
  const submit = page.getByRole('button', { name: 'Xác nhận soát vé' });
  await input.fill(randomBytes(16).toString('base64url'));
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('Không tìm thấy vé');
  await input.fill(bookingCode);
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('đã bị hủy');
});
