import { expect } from '@playwright/test';
import { formatDateTime } from '../../shared/src/utils/format.js';
import { captureResponse, localOrigin } from '../helpers/checkout.js';
import { customerRequest, payForHistoryTicket } from '../helpers/history-booking.js';
import { apiRequest, nextShowtimeSlot, responseData, test } from '../helpers/test-data.js';

const checkinsPath = '/api/v1/checkins';
const showtimesPath = '/api/v1/admin/showtimes';
const checkinCancellationDenied = 'Vé đã được soát check-in, không thể hủy';

test.skip(process.env.E2E_REAL_BOOKINGS !== '1', 'Requires a standard isolated Compose stack');
test.use({ timezoneId: 'Asia/Ho_Chi_Minh', screenshot: 'off', trace: 'off', video: 'off' });
test.describe.configure({ timeout: 60_000 });
test.beforeAll(({ baseURL }) => localOrigin(baseURL));

async function submitCheckin(page, bookingCode) {
  await page.getByLabel('Mã đặt chỗ từ vé hoặc mã QR').fill(bookingCode);
  const response = await captureResponse(page, 'POST', checkinsPath, () =>
    page.getByRole('button', { name: 'Xác nhận soát vé', exact: true }).click()
  );
  expect(response.request().postDataJSON()).toEqual({ bookingCode });
  return response;
}

async function expectCheckinDenied(page, response, status, detail) {
  expect(response.status()).toBe(status);
  expect(await response.json()).toMatchObject({ status, code: `HTTP_${status}`, detail });
  await expect(page.getByRole('alert')).toHaveText(detail);
  await expect(page.getByRole('heading', { name: 'Soát vé thành công' })).toHaveCount(0);
}

test('assigned staff check in a paid ticket once and other-cinema staff are denied', async ({
  baseURL,
  loginAs,
  testData,
}) => {
  const namespace = { namespaceSuffix: '-task16-checkin' };
  const fixture = await testData.createHistoryShowtime(namespace);
  const { showtime } = fixture;
  const account = await testData.createHistoryCustomer(namespace);
  const staff = await testData.createCheckinStaff(showtime.cinemaId);
  const otherStaff = await testData.createCheckinStaff();
  const customer = await loginAs('customer', account.credentials);
  const origin = localOrigin(baseURL);
  const refresh = await apiRequest(customer.context, 'POST', '/api/v1/auth/refresh', {
    headers: { origin },
  });
  const { accessToken } = await responseData(refresh);
  expect(Boolean(accessToken)).toBe(true);

  const booking = await payForHistoryTicket(
    fixture,
    account.user,
    customerRequest(customer.context, accessToken, origin),
    {
      async cleanupPaidBooking({ id }) {
        const existing = await testData.getAdminBooking(id);
        const cancel = await testData.cancelAdminBooking(id, 'Task 16 E2E cleanup', 409);
        if (existing.checkedInAt) {
          expect(cancel.status()).toBe(409);
          expect(await cancel.json()).toMatchObject({ detail: checkinCancellationDenied });
          expect(await testData.getAdminBooking(id)).toMatchObject({
            id,
            status: 'paid',
            checkedInAt: existing.checkedInAt,
            checkedInBy: existing.checkedInBy,
          });
        } else {
          expect(cancel.status()).toBe(200);
          expect(await testData.getAdminBooking(id)).toMatchObject({ id, status: 'cancelled' });
        }
      },
    }
  );
  const paidBooking = {
    id: booking.id,
    bookingCode: booking.bookingCode,
    status: 'paid',
    totalAmount: fixture.unitPrice * 2,
    seatCodes: ['A1', 'A2'],
    paidAt: expect.any(String),
    showtime: { id: showtime.id, cinemaId: showtime.cinemaId, status: 'on_sale' },
  };
  expect(await testData.getAdminBooking(booking.id)).toMatchObject({
    ...paidBooking,
    checkedInAt: null,
    checkedInBy: null,
  });

  const wrong = await loginAs('staff', otherStaff.credentials);
  expect(wrong.user).toMatchObject({ id: otherStaff.user.id, cinemaId: otherStaff.user.cinemaId });
  expect(wrong.user.cinemaId).not.toBe(showtime.cinemaId);
  await wrong.page.goto('/admin/checkin');
  await expect(wrong.page.getByRole('heading', { name: 'Soát vé', exact: true })).toBeVisible();
  await expectCheckinDenied(
    wrong.page,
    await submitCheckin(wrong.page, booking.bookingCode),
    403,
    'Bạn không có quyền soát vé tại rạp này'
  );
  expect(await testData.getAdminBooking(booking.id)).toMatchObject({
    checkedInAt: null,
    checkedInBy: null,
  });

  const authorized = await loginAs('staff', staff.credentials);
  expect(authorized.user).toMatchObject({ id: staff.user.id, cinemaId: showtime.cinemaId });
  const page = authorized.page;
  await page.goto('/admin/checkin');
  await expect(page.getByRole('heading', { name: 'Soát vé', exact: true })).toBeVisible();
  const started = Date.now();
  const accepted = await submitCheckin(page, booking.bookingCode);
  expect(accepted.status()).toBe(201);
  const checkin = await responseData(accepted);
  expect(checkin).toEqual({
    bookingCode: booking.bookingCode,
    movieTitle: showtime.movieTitle,
    cinemaName: showtime.cinemaName,
    seats: ['A1', 'A2'],
    checkedInAt: expect.any(String),
  });
  const timestamp = Date.parse(checkin.checkedInAt);
  expect(timestamp).toBeGreaterThanOrEqual(started - 5000);
  expect(timestamp).toBeLessThanOrEqual(Date.now() + 5000);
  await expect(page.getByRole('heading', { name: 'Soát vé thành công' })).toBeVisible();
  await expect(
    page.getByText(`${showtime.movieTitle} · ${showtime.cinemaName}`, { exact: true })
  ).toBeVisible();
  await expect(page.getByText('Ghế: A1, A2', { exact: true })).toBeVisible();
  await expect(
    page.getByText(`Thời gian soát vé: ${formatDateTime(checkin.checkedInAt)}`, { exact: true })
  ).toBeVisible();

  const recorded = await testData.getAdminBooking(booking.id);
  expect(recorded).toMatchObject({
    ...paidBooking,
    checkedInAt: checkin.checkedInAt,
    checkedInBy: staff.user.id,
  });
  await expectCheckinDenied(
    page,
    await submitCheckin(page, booking.bookingCode),
    409,
    'Vé đã được soát'
  );
  expect(await testData.getAdminBooking(booking.id)).toEqual(recorded);
});

test('a manager opens, starts, and completes a scheduled showtime with the expected public visibility', async ({
  loginAs,
  request,
  testData,
}) => {
  const { cinema, movie, room, manager, credentials } = await testData.createSchedulingFixtures({
    namespaceSuffix: '-task16-lifecycle',
    finishOnTeardown: true,
  });
  const { page: admin } = await loginAs('admin');
  const { date, startsAt } = nextShowtimeSlot();

  await admin.goto('/admin/showtimes');
  await admin.getByRole('button', { name: 'Lập suất chiếu', exact: true }).click();
  const form = admin.getByRole('dialog', { name: 'Lập suất chiếu' });
  await form.getByRole('combobox', { name: 'Cụm rạp' }).selectOption(cinema.id);
  await form.getByRole('combobox', { name: 'Phim', exact: true }).selectOption(movie.id);
  await form.getByRole('combobox', { name: 'Phòng chiếu' }).selectOption(room.id);
  await form.getByRole('combobox', { name: 'Định dạng' }).selectOption('imax');
  await form.getByLabel('Ngày giờ bắt đầu').fill(`${date}T19:00`);
  const scheduledResponse = await captureResponse(admin, 'POST', showtimesPath, () =>
    form.getByRole('button', { name: 'Lưu suất chiếu', exact: true }).click()
  );
  expect(scheduledResponse.status()).toBe(201);
  const scheduled = await responseData(scheduledResponse);
  expect(scheduled).toMatchObject({
    cinemaId: cinema.id,
    movieId: movie.id,
    roomId: room.id,
    startsAt,
    status: 'scheduled',
  });
  await expect(form).toBeHidden();

  const publicQuery = new URLSearchParams({
    cinemaId: cinema.id,
    movieId: movie.id,
    roomId: room.id,
  });
  async function assertPublicSchedule(expected) {
    const response = await request.get(`/api/v1/showtimes?${publicQuery}`);
    expect(response.status()).toBe(200);
    expect(await responseData(response)).toEqual(expected);
  }
  await assertPublicSchedule([]);

  const { page, user } = await loginAs('manager', credentials);
  expect(user).toMatchObject({ id: manager.id, role: 'manager', cinemaId: cinema.id });
  await page.goto('/admin/showtimes');
  await page.getByRole('textbox', { name: 'Tìm suất chiếu' }).fill(movie.title);
  const row = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: movie.title, exact: true }),
  });
  await expect(row.getByRole('cell', { name: 'Đã lập lịch', exact: true })).toBeVisible();
  const path = `${showtimesPath}/${scheduled.id}/status`;
  for (const [action, status, label] of [
    ['Mở bán', 'on_sale', 'Đang mở bán'],
    ['Bắt đầu', 'started', 'Đang chiếu'],
    ['Hoàn tất', 'completed', 'Đã hoàn tất'],
  ]) {
    const updated = await captureResponse(page, 'PATCH', path, () =>
      row.getByRole('button', { name: action, exact: true }).click()
    );
    expect(updated.status()).toBe(200);
    expect(updated.request().postDataJSON()).toEqual({ status });
    const expected = { ...scheduled, status };
    expect(await responseData(updated)).toEqual(expected);
    await expect(row.getByRole('cell', { name: label, exact: true })).toBeVisible();
    expect(await testData.getAdminShowtime(scheduled.id)).toEqual(expected);
    await assertPublicSchedule(status === 'on_sale' ? [expected] : []);
  }
});
