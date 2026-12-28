import { expect } from '@playwright/test';
import { nextShowtimeSlot, test } from '../helpers/test-data.js';

const adminPath = '/api/v1/admin/showtimes';

test.use({ timezoneId: 'Asia/Ho_Chi_Minh' });

async function submit(page, method, path, button) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === method && new URL(response.url()).pathname === path,
      { timeout: 8000 }
    ),
    button.click(),
  ]);
  return response;
}

async function findAdminRow(page, title) {
  await page.getByRole('textbox', { name: 'Tìm suất chiếu' }).fill(title);
  const row = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: title, exact: true }),
  });
  await expect(row).toHaveCount(1);
  return row;
}

async function filterPublicSchedule(page, { cinemaId, date, format }) {
  const schedule = page.getByRole('region', { name: 'Lịch chiếu theo rạp' });
  await schedule.getByLabel('Cụm rạp').selectOption(cinemaId);
  await schedule.getByLabel('Ngày chiếu').fill(date);
  await schedule.getByLabel('Định dạng').selectOption(format);
  await schedule.getByLabel('Khung giờ').selectOption('morning');
  return schedule;
}

test('admin schedules a showtime and its cinema manager opens sales', async ({
  loginAs,
  page,
  testData,
}) => {
  const { cinema, room, movie, manager, credentials, unitPrice } =
    await testData.createSchedulingFixtures();
  const { page: admin } = await loginAs('admin');
  const date = nextShowtimeSlot().date;
  const localTime = `${date}T00:30`;
  const startsAt = new Date(`${localTime}:00+07:00`).toISOString();
  const format = 'imax';
  const filters = { cinemaId: cinema.id, date, format };
  const publicQuery = new URLSearchParams({
    q: movie.title,
    cinemaId: cinema.id,
    movieId: movie.id,
    roomId: room.id,
    dateFrom: date,
    dateTo: date,
    format,
  });

  await admin.goto('/admin/showtimes');
  await admin.getByRole('button', { name: 'Lập suất chiếu', exact: true }).click();
  const form = admin.getByRole('dialog', { name: 'Lập suất chiếu' });
  await form.getByRole('combobox', { name: 'Cụm rạp' }).selectOption(cinema.id);
  await form.getByRole('combobox', { name: 'Phim', exact: true }).selectOption(movie.id);
  await form.getByRole('combobox', { name: 'Phòng chiếu' }).selectOption(room.id);
  await form.getByLabel('Ngày giờ bắt đầu').fill(localTime);
  const formatInput = form.getByRole('combobox', { name: 'Định dạng' });
  const save = form.getByRole('button', { name: 'Lưu suất chiếu' });

  await formatInput.selectOption('2d');
  const invalid = await submit(admin, 'POST', adminPath, save);
  expect(invalid.status()).toBe(422);
  await expect(form.getByRole('alert')).toHaveText('Chưa cấu hình bảng giá cho loại ghế: standard');

  await formatInput.selectOption(format);
  const create = await submit(admin, 'POST', adminPath, save);
  expect(create.status()).toBe(201);
  const { data: created } = await create.json();
  expect(created.id).toMatch(/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i);
  const scheduled = {
    id: created.id,
    cinemaId: cinema.id,
    cinemaName: cinema.name,
    movieId: movie.id,
    movieTitle: movie.title,
    roomId: room.id,
    roomName: room.name,
    format,
    startsAt,
    status: 'scheduled',
    seatCount: 2,
  };
  expect(created).toEqual(scheduled);
  await expect(form).toBeHidden();

  await admin.reload();
  const scheduledRow = await findAdminRow(admin, movie.title);
  await expect(scheduledRow.getByRole('cell', { name: 'Đã lập lịch', exact: true })).toBeVisible();
  await scheduledRow.getByRole('button', { name: 'Sửa', exact: true }).click();
  const editor = admin.getByRole('dialog', { name: 'Sửa suất chiếu' });
  await expect(editor.getByRole('combobox', { name: 'Cụm rạp' })).toHaveValue(cinema.id);
  await expect(editor.getByRole('combobox', { name: 'Phim', exact: true })).toHaveValue(movie.id);
  await expect(editor.getByRole('combobox', { name: 'Phòng chiếu' })).toHaveValue(room.id);
  await expect(editor.getByRole('combobox', { name: 'Định dạng' })).toHaveValue(format);
  await expect(editor.getByLabel('Ngày giờ bắt đầu')).toHaveValue(localTime);
  await editor.getByRole('button', { name: 'Đóng', exact: true }).click();
  expect(await testData.getAdminShowtime(created.id)).toEqual(scheduled);

  const publicPath = `/api/v1/showtimes?${publicQuery}`;
  const before = await page.request.get(publicPath);
  expect(before.status()).toBe(200);
  expect((await before.json()).data).toEqual([]);
  await page.goto('/showtimes');
  const filteredBefore = await filterPublicSchedule(page, filters);
  await expect(
    filteredBefore.getByRole('heading', { name: 'Không có suất chiếu phù hợp' })
  ).toBeVisible();
  await expect(filteredBefore.getByRole('heading', { name: movie.title, exact: true })).toHaveCount(
    0
  );

  const { page: managerPage, user } = await loginAs('manager', credentials);
  expect(user).toMatchObject({ id: manager.id, cinemaId: cinema.id, role: 'manager' });
  await managerPage.goto('/admin/showtimes');
  const managerRow = await findAdminRow(managerPage, movie.title);
  await expect(managerRow.getByRole('cell', { name: 'Đã lập lịch', exact: true })).toBeVisible();
  const opened = await submit(
    managerPage,
    'PATCH',
    `${adminPath}/${created.id}/status`,
    managerRow.getByRole('button', { name: 'Mở bán', exact: true })
  );
  expect(opened.status()).toBe(200);
  const onSale = { ...scheduled, status: 'on_sale' };
  expect((await opened.json()).data).toEqual(onSale);
  await expect(managerRow.getByRole('cell', { name: 'Đang mở bán', exact: true })).toBeVisible();
  await managerPage.reload();
  const reloaded = await findAdminRow(managerPage, movie.title);
  await expect(reloaded.getByRole('cell', { name: 'Đang mở bán', exact: true })).toBeVisible();
  await expect(reloaded.getByRole('button', { name: 'Mở bán', exact: true })).toHaveCount(0);
  expect(await testData.getAdminShowtime(created.id)).toEqual(onSale);

  const after = await page.request.get(publicPath);
  expect(after.status()).toBe(200);
  expect((await after.json()).data).toEqual([onSale]);
  await page.reload();
  const filteredAfter = await filterPublicSchedule(page, filters);
  await expect(filteredAfter.getByRole('status')).toHaveText('1 suất chiếu');
  const publicRow = filteredAfter.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: movie.title, exact: true }),
  });
  await expect(publicRow.getByText('00:30', { exact: true })).toHaveAttribute('datetime', startsAt);
  await expect(publicRow.getByRole('link', { name: /^Chọn ghế / })).toHaveAttribute(
    'href',
    `/showtimes/${created.id}/seats`
  );

  const map = await page.request.get(`/api/v1/showtimes/${created.id}/seats`);
  expect(map.status()).toBe(200);
  const { data } = await map.json();
  expect(data.seats.map(({ seatCode, price }) => ({ seatCode, price }))).toEqual([
    { seatCode: 'A1', price: unitPrice },
    { seatCode: 'A2', price: unitPrice },
  ]);
});
