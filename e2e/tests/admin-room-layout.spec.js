import { errors, expect } from '@playwright/test';
import { test } from '../helpers/test-data.js';

function matchesRoomRequest(request, method, path) {
  return request.method() === method && new URL(request.url()).pathname === path;
}

async function openRoomEditor(page, room, path, seatCount) {
  await page.getByRole('textbox', { name: 'Tìm phòng hoặc cụm rạp' }).fill(room.name);
  const roomRow = page.getByRole('row').filter({
    has: page.getByText(room.name, { exact: true }),
  });
  await expect(roomRow.getByText(`${seatCount} ghế`, { exact: true })).toBeVisible();
  const [response] = await Promise.all([
    page.waitForResponse((response) => matchesRoomRequest(response.request(), 'GET', path)),
    roomRow.getByRole('button', { name: 'Sửa sơ đồ', exact: true }).click(),
  ]);
  expect(response.status(), `GET ${path}`).toBe(200);
  return (await response.json()).data;
}

test('admin edits and persists standard, VIP, and couple seats', async ({ loginAs, testData }) => {
  const room = await testData.createRoomForLayout();
  const { page } = await loginAs('admin');
  const path = `/api/v1/admin/rooms/${room.id}`;
  const form = page.getByRole('dialog', { name: 'Chỉnh sửa phòng chiếu' });
  const rowLabels = form.getByRole('textbox', { name: 'Hàng', exact: true });
  const rowCounts = form.getByRole('spinbutton', { name: 'Số ghế', exact: true });
  const rowTypes = form.getByRole('combobox', { name: 'Loại ghế của hàng', exact: true });
  const addRow = form.getByRole('button', { name: 'Thêm hàng', exact: true });
  const save = form.getByRole('button', { name: 'Lưu phòng và sơ đồ ghế', exact: true });
  let updateAttempts = 0;
  page.on('request', (request) => {
    if (matchesRoomRequest(request, 'PUT', path)) updateAttempts += 1;
  });

  await page.goto('/admin/rooms');
  const initial = await openRoomEditor(page, room, path, 1);
  expect(initial).toMatchObject({ id: room.id, seatCount: 1 });
  await expect(rowLabels).toHaveCount(1);
  await expect(rowLabels.nth(0)).toHaveValue('A');
  await expect(rowCounts.nth(0)).toHaveValue('1');
  await expect(rowTypes.nth(0)).toHaveValue('standard');

  await rowCounts.nth(0).fill('2');
  await addRow.click();
  await expect(rowLabels.nth(1)).toHaveValue('B');
  await rowCounts.nth(1).fill('2');
  await rowTypes.nth(1).selectOption('vip');
  await addRow.click();
  await expect(rowLabels.nth(2)).toHaveValue('C');
  await rowCounts.nth(2).fill('3');
  await rowTypes.nth(2).selectOption('couple');
  const oddCountError = form.getByRole('alert').filter({
    hasText: 'Hàng ghế đôi phải có số ghế chẵn để ghép thành cặp.',
  });
  await expect(save).toBeEnabled();
  const [sentInvalidUpdate] = await Promise.all([
    page
      .waitForRequest((request) => matchesRoomRequest(request, 'PUT', path), { timeout: 500 })
      .then(() => true)
      .catch((error) => {
        if (!(error instanceof errors.TimeoutError)) throw error;
        return false;
      }),
    save.click(),
  ]);
  expect(sentInvalidUpdate, 'PUT sent with an odd couple seat count').toBe(false);
  await expect(form).toBeVisible();
  await expect(oddCountError).toBeVisible();
  await expect(form.getByText('Sơ đồ ghế chưa hợp lệ.', { exact: true })).toBeVisible();

  await rowCounts.nth(2).fill('4');
  await expect(oddCountError).toBeHidden();
  const [update] = await Promise.all([
    page.waitForResponse((response) => matchesRoomRequest(response.request(), 'PUT', path)),
    save.click(),
  ]);
  expect(update.status(), `PUT ${path}`).toBe(200);
  await expect(form).toBeHidden();

  await page.reload();
  const persisted = await openRoomEditor(page, room, path, 8);
  await expect(form.getByLabel('Tên phòng')).toHaveValue(room.name);
  await expect(form.getByLabel('Cụm rạp', { exact: true })).toHaveValue(room.cinemaId);

  const expectedRows = [
    { label: 'A', type: 'standard', groups: [null, null] },
    { label: 'B', type: 'vip', groups: [null, null] },
    { label: 'C', type: 'couple', groups: ['C-1', 'C-1', 'C-2', 'C-2'] },
  ];
  await expect(rowLabels).toHaveCount(expectedRows.length);
  for (const [index, { label, type, groups }] of expectedRows.entries()) {
    await expect(rowLabels.nth(index)).toHaveValue(label);
    await expect(rowCounts.nth(index)).toHaveValue(String(groups.length));
    await expect(rowTypes.nth(index)).toHaveValue(type);
    await expect(form.getByLabel(`Bản xem trước hàng ${label}`).locator('span')).toHaveText(
      groups.map((_, index) => `${label}${index + 1}`)
    );
  }

  expect(persisted).toMatchObject({
    id: room.id,
    name: room.name,
    cinemaId: room.cinemaId,
    seatCount: 8,
    seats: expectedRows.flatMap(({ label, type, groups }) =>
      groups.map((coupleGroup, index) => ({
        seatCode: `${label}${index + 1}`,
        rowLabel: label,
        colNumber: index + 1,
        seatType: type,
        coupleGroup,
      }))
    ),
  });
  expect(new Set(persisted.seats.map(({ id }) => id)).size).toBe(8);
  expect(updateAttempts).toBe(1);
});
