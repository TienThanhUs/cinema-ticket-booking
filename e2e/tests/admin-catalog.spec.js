import { expect } from '@playwright/test';
import { seedCatalogIds } from '../../backend/api/seeds/02_catalog.js';
import { test } from '../helpers/test-data.js';

const moviesPath = '/api/v1/admin/movies';
const genre = { id: seedCatalogIds.genres.drama, name: 'Chính kịch', slug: 'chinh-kich' };

async function openCreateForm(page, movie) {
  await page.getByRole('button', { name: 'Thêm phim', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Thêm phim' });
  await form.getByLabel('Tên phim').fill(movie.title);
  await form.getByLabel('Slug chia sẻ').fill(movie.slug);
  await form.getByLabel('Mô tả', { exact: true }).fill(movie.synopsis);
  await form.getByLabel('Thời lượng (phút)').fill(String(movie.durationMinutes));
  await form.getByLabel('Phân loại độ tuổi').selectOption(movie.ageRating);
  await form.getByLabel('Ngày phát hành').fill(movie.releaseDate);
  await form.getByLabel('Ngôn ngữ').fill(movie.language);
  await form.getByLabel('Trạng thái').selectOption(movie.status);
  const checkbox = form.getByRole('checkbox', { name: genre.name, exact: true });
  await expect(checkbox).toHaveValue(genre.id);
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await expect(checkbox).toBeChecked();
  return form;
}

async function submitMovie(page, form) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && new URL(response.url()).pathname === moviesPath
    ),
    form.getByRole('button', { name: 'Lưu phim' }).click(),
  ]);
  return response;
}

test('admin publishes a movie with the selected seeded genre', async ({ loginAs, testData }) => {
  const identity = testData.unique();
  const movie = {
    title: identity.name,
    slug: `${identity.code}-task07`,
    synopsis: 'A catalog entry created by the admin E2E test.',
    posterUrl: null,
    durationMinutes: 107,
    ageRating: 'T13',
    releaseDate: '2026-11-15',
    language: 'Tiếng Anh',
    status: 'published',
  };
  const { page, context } = await loginAs('admin');
  await page.goto('/admin/movies');
  const form = await openCreateForm(page, movie);
  testData.trackAdminMovie(movie);
  const create = await submitMovie(page, form);
  expect(create.status()).toBe(201);
  const { data: created } = await create.json();
  expect(created.id).toMatch(/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i);
  const expected = { id: created.id, ...movie, genres: [genre] };
  expect(created).toEqual(expected);
  await expect(form).toBeHidden();

  const duplicateForm = await openCreateForm(page, movie);
  const duplicate = await submitMovie(page, duplicateForm);
  expect(duplicate.status()).toBe(409);
  await expect(duplicateForm.getByRole('alert')).toHaveText('Slug phim đã được sử dụng');
  await duplicateForm.getByRole('button', { name: 'Hủy', exact: true }).click();

  await page.reload();
  await page.getByRole('textbox', { name: 'Tìm phim' }).fill(movie.title);
  const row = page.getByRole('row').filter({
    has: page.getByText(movie.title, { exact: true }),
  });
  await expect(row).toHaveCount(1);
  await expect(row.getByRole('cell', { name: genre.name, exact: true })).toBeVisible();
  await expect(row.getByRole('cell', { name: '107 phút', exact: true })).toBeVisible();
  await expect(row.getByRole('cell', { name: movie.language, exact: true })).toBeVisible();
  await expect(row.getByRole('cell', { name: 'Đang phát hành', exact: true })).toBeVisible();
  await row.getByRole('button', { name: 'Sửa', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Chỉnh sửa phim' });
  await expect(editor.getByLabel('Tên phim')).toHaveValue(movie.title);
  await expect(editor.getByLabel('Slug chia sẻ')).toHaveValue(movie.slug);
  await expect(editor.getByLabel('Mô tả', { exact: true })).toHaveValue(movie.synopsis);
  await expect(editor.getByLabel('Ngày phát hành')).toHaveValue(movie.releaseDate);
  await expect(editor.getByLabel('Phân loại độ tuổi')).toHaveValue(movie.ageRating);
  const selectedGenre = editor.getByRole('checkbox', { name: genre.name, exact: true });
  await expect(selectedGenre).toHaveValue(genre.id);
  await expect(selectedGenre).toBeChecked();
  await expect(editor.getByRole('checkbox', { checked: true })).toHaveCount(1);

  expect(await testData.getAdminMovie(created.id)).toEqual(expected);
  const published = await context.request.get(`/api/v1/movies/${movie.slug}`);
  expect(published.status()).toBe(200);
  expect((await published.json()).data).toEqual(expected);
});
