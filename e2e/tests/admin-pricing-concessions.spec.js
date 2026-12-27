import { expect } from '@playwright/test';
import { formatCurrency } from '../../shared/src/utils/format.js';
import { test } from '../helpers/test-data.js';

const pricingPath = '/api/v1/admin/pricing';
const concessionsPath = '/api/v1/admin/concessions';
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

async function submit(page, method, path, button) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === method && new URL(response.url()).pathname === path
    ),
    button.click(),
  ]);
  return response;
}

async function openPricingForm(page, { cinemaId, format, seatType }) {
  await page.getByRole('button', { name: 'Thêm đơn giá', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Thêm đơn giá' });
  await form.getByRole('combobox', { name: 'Cụm rạp' }).selectOption(cinemaId);
  await form.getByRole('combobox', { name: 'Định dạng' }).selectOption(format);
  await form.getByRole('combobox', { name: 'Loại ghế' }).selectOption(seatType);
  return form;
}

async function findConcessionRow(page, name) {
  const table = page.getByRole('table');
  await expect(table).toBeVisible();
  const row = table.getByRole('row').filter({
    has: page.getByRole('rowheader', { name, exact: true }),
  });
  const pagination = page.getByRole('navigation', { name: 'Trang danh mục' });
  for (let pageNumber = 2; !(await row.count()); pageNumber += 1) {
    const next = pagination.getByRole('button', { name: 'Sau' });
    if (!(await next.count()) || !(await next.isEnabled())) break;
    await next.click();
    await expect(pagination.getByText(new RegExp(`^Trang ${pageNumber}/`))).toBeVisible();
  }
  await expect(row).toBeVisible();
  return row;
}

test('admin creates and changes a cinema-scoped ticket price', async ({ loginAs, testData }) => {
  const format = '3d';
  const seatType = 'vip';
  const cinema = await testData.createPricingCinema({ format, seatType });
  const scope = { cinemaId: cinema.id, format, seatType };
  const { page } = await loginAs('admin');
  await page.goto('/admin/pricing');
  const form = await openPricingForm(page, scope);
  const price = form.getByRole('spinbutton', { name: 'Giá một ghế (VND)' });
  const save = form.getByRole('button', { name: 'Lưu đơn giá' });
  let createAttempts = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === pricingPath) {
      createAttempts += 1;
    }
  });

  await price.fill('-1000');
  await save.click();
  expect(await price.evaluate((input) => input.validity.rangeUnderflow)).toBe(true);
  await expect(form).toBeVisible();
  expect(await testData.getPricingRules(scope)).toEqual([]);
  expect(createAttempts).toBe(0);

  const initialPrice = 127000;
  await price.fill(String(initialPrice));
  const create = await submit(page, 'POST', pricingPath, save);
  expect(create.status()).toBe(201);
  const { data: created } = await create.json();
  expect(created.id).toMatch(uuid);
  const expected = { id: created.id, ...scope, cinemaName: cinema.name, unitPrice: initialPrice };
  expect(created).toEqual(expected);
  await expect(form).toBeHidden();

  const duplicate = await openPricingForm(page, scope);
  await duplicate.getByRole('spinbutton', { name: 'Giá một ghế (VND)' }).fill('155000');
  const conflict = await submit(
    page,
    'POST',
    pricingPath,
    duplicate.getByRole('button', { name: 'Lưu đơn giá' })
  );
  expect(conflict.status()).toBe(409);
  await expect(duplicate.getByRole('alert')).toHaveText(
    'Bảng giá cho cụm rạp, định dạng và loại ghế này đã tồn tại'
  );
  await duplicate.getByRole('button', { name: 'Đóng', exact: true }).click();
  expect(await testData.getPricingRules(scope)).toEqual([expected]);

  await page.getByRole('combobox', { name: 'Lọc cụm rạp' }).selectOption(cinema.id);
  const row = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: cinema.name, exact: true }),
  });
  await expect(
    row.getByRole('cell', { name: formatCurrency(initialPrice), exact: true })
  ).toBeVisible();
  await row.getByRole('button', { name: 'Sửa', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Sửa đơn giá' });
  const edited = { ...expected, unitPrice: 143000 };
  await editor
    .getByRole('spinbutton', { name: 'Giá một ghế (VND)' })
    .fill(String(edited.unitPrice));
  const update = await submit(
    page,
    'PUT',
    `${pricingPath}/${created.id}`,
    editor.getByRole('button', { name: 'Lưu đơn giá' })
  );
  expect(update.status()).toBe(200);
  expect((await update.json()).data).toEqual(edited);
  await expect(editor).toBeHidden();

  await page.reload();
  await page.getByRole('combobox', { name: 'Lọc cụm rạp' }).selectOption(cinema.id);
  await page.getByRole('combobox', { name: 'Lọc định dạng' }).selectOption(format);
  await page.getByRole('combobox', { name: 'Lọc loại ghế' }).selectOption(seatType);
  for (const value of ['3D', 'Ghế VIP', formatCurrency(edited.unitPrice)]) {
    await expect(row.getByRole('cell', { name: value, exact: true })).toBeVisible();
  }
  await expect(row).toHaveCount(1);
  expect(await testData.getPricingRules(scope)).toEqual([edited]);
});

test('real admin creates, edits, and takes a concession combo off sale', async ({
  loginAs,
  testData,
}) => {
  const item = {
    name: `Combo ${testData.unique().code}-task08`,
    description: 'Một bắp rang và hai nước ngọt',
    price: 89000,
    active: true,
  };
  const { page, context } = await loginAs('admin');
  await page.goto('/admin/concessions');
  await page.getByRole('button', { name: 'Thêm món', exact: true }).click({ timeout: 8000 });
  const form = page.locator('main form');
  const price = form.getByRole('spinbutton', { name: 'Giá (VND)' });
  const save = form.getByRole('button', { name: 'Lưu món' });
  await form.getByLabel('Tên món').fill(item.name);
  await form.getByLabel('Mô tả').fill(item.description);
  await expect(form.getByRole('checkbox', { name: 'Đang bán' })).toBeChecked();

  await price.fill('12.5');
  await save.click();
  await expect(form.getByRole('alert')).toHaveText(
    'Nhập giá bằng số nguyên từ 0 đến 100.000.000 đ'
  );
  await expect(price).toHaveAttribute('aria-invalid', 'true');

  testData.trackAdminConcession(item.name);
  await price.fill(String(item.price));
  const create = await submit(page, 'POST', concessionsPath, save);
  expect(create.status()).toBe(201);
  const { data: created } = await create.json();
  expect(created.id).toMatch(uuid);
  expect(created).toEqual({ id: created.id, ...item });
  await expect(form).toBeHidden();
  const path = `${concessionsPath}/${created.id}`;

  const row = await findConcessionRow(page, item.name);
  await expect(
    row.getByRole('cell', { name: formatCurrency(item.price), exact: true })
  ).toBeVisible();
  await row.getByRole('button', { name: `Sửa ${item.name}` }).click();
  const edited = { ...created, description: 'Hai bắp rang và hai nước ngọt', price: 119000 };
  await form.getByLabel('Mô tả').fill(edited.description);
  await price.fill(String(edited.price));
  const update = await submit(page, 'PUT', path, save);
  expect(update.status()).toBe(200);
  expect((await update.json()).data).toEqual(edited);
  await expect(form).toBeHidden();

  await page.reload();
  const storedRow = await findConcessionRow(page, item.name);
  await expect(
    storedRow.getByRole('cell', { name: formatCurrency(edited.price), exact: true })
  ).toBeVisible();
  await expect(storedRow.getByRole('cell', { name: 'Đang bán', exact: true })).toBeVisible();
  await storedRow.getByRole('button', { name: `Sửa ${item.name}` }).click();
  await expect(form.getByLabel('Tên món')).toHaveValue(item.name);
  await expect(form.getByLabel('Mô tả')).toHaveValue(edited.description);
  await expect(price).toHaveValue(String(edited.price));
  await expect(form.getByRole('checkbox', { name: 'Đang bán' })).toBeChecked();
  await form.getByRole('button', { name: 'Quay lại' }).click();
  expect(await testData.getAdminConcession(created.id)).toEqual(edited);
  const activeCatalog = await context.request.get('/api/v1/concessions?pageSize=100');
  expect(activeCatalog.status()).toBe(200);
  expect((await activeCatalog.json()).data).toContainEqual(edited);

  await storedRow.getByRole('button', { name: `Ngừng bán ${item.name}` }).click();
  const confirm = page.getByRole('dialog', { name: `Ngừng bán ${item.name}?` });
  const stop = await submit(
    page,
    'DELETE',
    path,
    confirm.getByRole('button', { name: 'Ngừng bán', exact: true })
  );
  expect(stop.status()).toBe(204);
  await expect(storedRow.getByRole('cell', { name: 'Ngừng bán', exact: true })).toBeVisible();
  expect(await testData.getAdminConcession(created.id)).toEqual({ ...edited, active: false });
  const updatedCatalog = await context.request.get('/api/v1/concessions?pageSize=100');
  expect(updatedCatalog.status()).toBe(200);
  expect((await updatedCatalog.json()).data).not.toContainEqual(
    expect.objectContaining({ id: created.id })
  );
});
