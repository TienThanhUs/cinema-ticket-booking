import { expect } from '@playwright/test';
import { test } from '../helpers/test-data.js';

test('the retired booking URL returns the not-found page and the seat URL loads real seats', async ({
  page,
  testData,
}) => {
  const { movie, showtime } = await testData.createShowtime();

  await page.goto(`/booking/${showtime.id}`);
  await expect(page.getByRole('heading', { name: 'Không tìm thấy trang' })).toBeVisible();

  await page.goto(`/showtimes/${showtime.id}/seats`);
  await expect(page.getByRole('heading', { name: 'Chọn ghế xem phim' })).toBeVisible();
  await expect(page.getByRole('heading', { name: movie.title, exact: true })).toBeVisible();
  const seats = page.getByRole('grid', { name: 'Lưới ghế ngồi' });
  await expect(seats.getByRole('gridcell')).toHaveCount(2);
  await expect(seats.getByRole('gridcell', { name: /^Ghế A1,/ })).toBeEnabled();
});
