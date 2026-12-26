import { expect } from '@playwright/test';
import { seedCatalogIds } from '../../backend/api/seeds/02_catalog.js';
import { nextShowtimeSlot, test } from '../helpers/test-data.js';

test('filters public showtimes, clears an empty result, and opens the matching seats', async ({
  page,
  testData,
}) => {
  const now = Date.now();
  const { date } = nextShowtimeSlot(new Date(now));
  const { date: followingDate } = nextShowtimeSlot(new Date(now + 86_400_000));
  const targetOptions = {
    cinemaId: seedCatalogIds.cinemas.dongKhoi,
    format: '2d',
    startsAt: `${date}T00:30:00+07:00`,
  };
  const [target, otherCinema, otherFormat, otherDate, otherTime] = await Promise.all([
    testData.createShowtime(targetOptions),
    testData.createShowtime({ ...targetOptions, cinemaId: seedCatalogIds.cinemas.suVanHanh }),
    testData.createShowtime({ ...targetOptions, format: '3d' }),
    testData.createShowtime({ ...targetOptions, startsAt: `${followingDate}T00:30:00+07:00` }),
    testData.createShowtime({ ...targetOptions, startsAt: `${date}T19:00:00+07:00` }),
  ]);
  const { movie, room, showtime } = target;
  expect(target.date).toBe(date);
  expect(showtime.startsAt.slice(0, 10)).not.toBe(date);
  await page.goto('/showtimes');

  const schedule = page.getByRole('region', { name: 'Lịch chiếu theo rạp' });
  const titleFor = (fixture) =>
    page.getByRole('heading', { name: fixture.movie.title, exact: true });
  const row = schedule.getByRole('listitem').filter({ has: titleFor(target) });
  const results = page.getByRole('status').filter({ hasText: /^\d+ suất chiếu$/ });
  const cinema = schedule.getByLabel('Cụm rạp');
  const screeningDate = schedule.getByLabel('Ngày chiếu');
  const format = schedule.getByLabel('Định dạng');
  const timeRange = schedule.getByLabel('Khung giờ');

  const controls = [otherCinema, otherFormat, otherDate, otherTime];
  const filters = [
    { name: 'cinema', apply: () => cinema.selectOption(showtime.cinemaId) },
    { name: 'format', apply: () => format.selectOption(showtime.format) },
    { name: 'Vietnam date', apply: () => screeningDate.fill(date) },
    { name: 'time range', apply: () => timeRange.selectOption('morning') },
  ];

  async function expectResults(visible, excluded = []) {
    let settled = schedule.filter({ has: results });
    for (const fixture of visible) settled = settled.filter({ has: titleFor(fixture) });
    for (const fixture of excluded) settled = settled.filter({ hasNot: titleFor(fixture) });
    await expect(settled).toBeVisible();
  }

  await expectResults([target, ...controls]);
  await expect(row.getByText('00:30', { exact: true })).toBeVisible();
  for (const [index, filter] of filters.entries()) {
    await test.step(`filter by ${filter.name}`, async () => {
      await filter.apply();
      await expectResults([target, ...controls.slice(index + 1)], controls.slice(0, index + 1));
    });
  }

  const emptyHeading = schedule.getByRole('heading', { name: 'Không có suất chiếu phù hợp' });
  await screeningDate.fill('2000-01-01');
  await expect(emptyHeading).toBeVisible();
  await expect(row).toHaveCount(0);
  const emptyState = emptyHeading.locator('..');
  await emptyState.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  for (const filter of [cinema, screeningDate, format, timeRange]) {
    await expect(filter).toHaveValue('');
  }
  await expectResults([target, ...controls]);
  await expect(emptyHeading).toHaveCount(0);

  for (const filter of filters) await filter.apply();
  await expectResults([target], controls);
  const selectSeats = row.getByRole('link', { name: /^Chọn ghế / });
  const seatPath = `/showtimes/${showtime.id}/seats`;
  await expect(selectSeats).toHaveAttribute('href', seatPath);
  await selectSeats.click();
  await expect(page).toHaveURL(seatPath);
  await expect(page.getByRole('heading', { name: 'Chọn ghế xem phim' })).toBeVisible();
  await expect(page.getByRole('heading', { name: movie.title, exact: true })).toBeVisible();
  const seats = page.getByRole('grid', { name: 'Lưới ghế ngồi' });
  await expect(seats.getByRole('gridcell')).toHaveCount(room.seats.length);
  for (const { seatCode } of room.seats) {
    const seat = seats.getByRole('gridcell', { name: new RegExp(`^Ghế ${seatCode},`) });
    await expect(seat).toBeVisible();
    await expect(seat).toBeEnabled();
  }
});
