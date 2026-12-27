import { expect } from '@playwright/test';
import { test } from '../helpers/test-data.js';

async function submitCreate(page, button, resource, testData) {
  const path = `/api/v1/admin/${resource}`;
  const created = page
    .waitForResponse(
      (response) =>
        response.request().method() === 'POST' && new URL(response.url()).pathname === path
    )
    .then(async (response) => {
      expect(response.status(), `POST ${path}`).toBe(201);
      const { data } = await response.json();
      // Register before checking the form or reloading so a later failure still cleans up.
      testData.trackAdminSetup(resource, data.id);
      return data;
    });
  const [record] = await Promise.all([created, button.click()]);
  return record;
}

test('admin creates a cinema and a room with two standard seats', async ({ loginAs, testData }) => {
  const { page } = await loginAs('admin');
  const cinema = testData.unique();
  const room = testData.unique();
  const city = 'Hồ Chí Minh';

  await page.goto('/admin/cinemas');
  await page.getByRole('button', { name: 'Thêm cụm rạp', exact: true }).first().click();
  const cinemaForm = page.getByRole('dialog', { name: 'Thêm cụm rạp' });
  await cinemaForm.getByLabel('Tên cụm rạp').fill(cinema.name);
  await cinemaForm.getByLabel('Slug').fill(cinema.code);
  await cinemaForm.getByLabel('Địa chỉ').fill('1 Nguyễn Huệ');
  await cinemaForm.getByLabel('Tỉnh / thành phố').fill(city);
  const { id: cinemaId } = await submitCreate(
    page,
    cinemaForm.getByRole('button', { name: 'Lưu cụm rạp' }),
    'cinemas',
    testData
  );
  await expect(cinemaForm).toBeHidden();

  await page.reload();
  const [cinemasResponse] = await Promise.all([
    page.waitForResponse((response) => {
      const { pathname, searchParams } = new URL(response.url());
      return (
        response.request().method() === 'GET' &&
        pathname === '/api/v1/admin/cinemas' &&
        searchParams.get('q') === cinema.name
      );
    }),
    page.getByRole('textbox', { name: 'Tìm cụm rạp' }).fill(cinema.name),
  ]);
  expect(cinemasResponse.status()).toBe(200);
  expect((await cinemasResponse.json()).data).toEqual([
    expect.objectContaining({
      id: cinemaId,
      name: cinema.name,
      slug: cinema.code,
      status: 'active',
    }),
  ]);
  const cinemaRow = page.getByRole('row').filter({
    has: page.getByText(cinema.name, { exact: true }),
  });
  await expect(cinemaRow.getByText(cinema.code, { exact: true })).toBeVisible();

  await page.goto('/admin/rooms');
  await page.getByRole('button', { name: 'Thêm phòng', exact: true }).first().click();
  const roomForm = page.getByRole('dialog', { name: 'Thêm phòng chiếu' });
  const selectedCinema = roomForm.getByLabel('Cụm rạp', { exact: true });
  await selectedCinema.selectOption({ label: `${cinema.name} · ${city}` });
  await expect(selectedCinema).toHaveValue(cinemaId);
  await roomForm.getByLabel('Tên phòng').fill(room.name);
  await roomForm.getByRole('button', { name: 'Thêm hàng' }).click();
  await roomForm.getByLabel('Số ghế', { exact: true }).fill('2');
  await roomForm.getByLabel('Loại ghế của hàng').selectOption('standard');
  const { id: roomId } = await submitCreate(
    page,
    roomForm.getByRole('button', { name: 'Lưu phòng và sơ đồ ghế' }),
    'rooms',
    testData
  );
  await expect(roomForm).toBeHidden();

  await page.reload();
  const cinemaFilter = page.getByRole('combobox', { name: 'Lọc theo cụm rạp' });
  await cinemaFilter.selectOption({ label: cinema.name });
  await expect(cinemaFilter).toHaveValue(cinemaId);
  const roomRow = page.getByRole('row').filter({
    has: page.getByText(room.name, { exact: true }),
  });
  await expect(roomRow.getByText(cinema.name, { exact: true })).toBeVisible();
  await expect(roomRow.getByText('2 ghế', { exact: true })).toBeVisible();

  const [roomResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        new URL(response.url()).pathname === `/api/v1/admin/rooms/${roomId}`
    ),
    roomRow.getByRole('button', { name: 'Sửa sơ đồ' }).click(),
  ]);
  expect(roomResponse.status()).toBe(200);
  expect((await roomResponse.json()).data).toMatchObject({
    id: roomId,
    name: room.name,
    cinemaId,
    cinemaName: cinema.name,
    status: 'active',
    seats: [1, 2].map((colNumber) => ({
      seatCode: `A${colNumber}`,
      rowLabel: 'A',
      colNumber,
      seatType: 'standard',
    })),
  });
});
