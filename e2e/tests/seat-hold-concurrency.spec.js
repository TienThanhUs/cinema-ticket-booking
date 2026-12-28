import { expect } from '@playwright/test';
import { apiRequest, responseData, test } from '../helpers/test-data.js';

const holdsPath = '/api/v1/seat-holds';
const mapRefreshTimeout = 12_000;

test.skip(process.env.E2E_REAL_BOOKINGS !== '1', 'Requires a standard isolated Compose stack');
test.use({ screenshot: 'off', trace: 'off', video: 'off' });
test.beforeAll(({ baseURL }) => {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(baseURL).hostname)) {
    throw new Error('Run the seat hold concurrency test only on a local isolated stack.');
  }
});

function apiResponse(page, method, path) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === method && new URL(response.url()).pathname === path,
    { timeout: 10_000 }
  );
}

function seatCell(page) {
  return page
    .getByRole('grid', { name: 'Lưới ghế ngồi' })
    .getByRole('gridcell', { name: /^Ghế A1,/ });
}

test('a guest sees another guest hold and release the same seat', async ({
  page: guestA,
  browser,
  baseURL,
  testData,
}) => {
  const { movie, showtime, teardown } = await testData.createShowtime({
    namespaceSuffix: '-task12',
    // Holding the first seat must leave at least two adjacent seats free.
    seatCount: 3,
  });
  const seatPage = `/showtimes/${showtime.id}/seats`;
  const seatMapPath = `/api/v1${seatPage}`;
  const contextB = await browser.newContext({ baseURL });
  let hold;
  let released = false;

  try {
    const guestB = await contextB.newPage();
    const [initialMap] = await Promise.all([
      apiResponse(guestA, 'GET', seatMapPath),
      guestA.goto(seatPage),
      guestB.goto(seatPage),
    ]);
    expect(initialMap.status()).toBe(200);
    const { showtime: shown, seats } = await responseData(initialMap);
    expect(shown).toMatchObject({ id: showtime.id, movieTitle: movie.title, status: 'on_sale' });
    expect(Date.parse(shown.startsAt)).toBeGreaterThan(Date.now());
    const seat = seats.find(({ seatCode }) => seatCode === 'A1');
    expect(seat).toMatchObject({ id: expect.any(String), status: 'available' });

    const aSeat = seatCell(guestA);
    const bSeat = seatCell(guestB);
    await expect(guestB.getByRole('heading', { name: movie.title, exact: true })).toBeVisible();
    await expect(bSeat).toHaveAccessibleName(/, Trống$/);
    await expect(bSeat).toBeEnabled();
    await expect(aSeat).toBeEnabled();
    await aSeat.click();
    await expect(aSeat).toHaveAttribute('aria-selected', 'true');

    const [holdResponse] = await Promise.all([
      apiResponse(guestA, 'POST', holdsPath),
      guestA.getByRole('button', { name: 'Giữ ghế', exact: true }).click(),
    ]);
    expect(holdResponse.status()).toBe(201);
    hold = await responseData(holdResponse);
    expect(holdResponse.request().postDataJSON()).toEqual({
      showtimeId: showtime.id,
      seatIds: [seat.id],
    });
    expect(hold.holdId).toMatch(/^[\da-f-]{36}$/i);
    expect(hold.showtimeId).toBe(showtime.id);
    expect(hold.seats.map(({ id, seatCode }) => ({ id, seatCode }))).toEqual([
      { id: seat.id, seatCode: 'A1' },
    ]);
    await expect(
      guestA.getByRole('status').filter({ hasText: 'Đã giữ ghế thành công' })
    ).toBeVisible();
    await expect(bSeat).toHaveAccessibleName(/, Đang giữ$/, { timeout: mapRefreshTimeout });
    await expect(bSeat).toBeDisabled();

    await guestA.getByRole('button', { name: 'Nhả ghế', exact: true }).click();
    const confirm = guestA.getByRole('dialog').filter({
      has: guestA.getByRole('heading', { name: 'Xác nhận nhả ghế', exact: true }),
    });
    await expect(confirm).toBeVisible();
    const releasePath = `${holdsPath}/${hold.holdId}`;
    const [releaseResponse] = await Promise.all([
      apiResponse(guestA, 'DELETE', releasePath),
      confirm.getByRole('button', { name: 'Xác nhận nhả ghế', exact: true }).click(),
    ]);
    expect(releaseResponse.status()).toBe(200);
    expect(await responseData(releaseResponse)).toEqual({
      holdId: hold.holdId,
      status: 'released',
    });
    released = true;
    await expect(confirm).toBeHidden();
    await expect(
      guestA.getByRole('status').filter({ hasText: 'Đã nhả lượt giữ ghế.' })
    ).toBeVisible();
    await expect(bSeat).toHaveAccessibleName(/, Trống$/, { timeout: mapRefreshTimeout });
    await expect(bSeat).toBeEnabled();
    expect(Date.now()).toBeLessThan(Date.parse(hold.expiresAt));
    await bSeat.click();
    await expect(bSeat).toHaveAttribute('aria-selected', 'true');
  } finally {
    await contextB.close();
    if (!released && hold?.showtimeId === showtime.id && hold.holdId && hold.holdToken) {
      // Release through the owner API if the browser flow fails before confirmation completes.
      await apiRequest(
        guestA.context(),
        'DELETE',
        `${holdsPath}/${hold.holdId}`,
        { headers: { 'x-hold-token': hold.holdToken } },
        409
      );
    }
    expect(await teardown(), 'fixture showtime, room, and movie cleanup').toBe(true);
    expect(await testData.getAdminShowtime(showtime.id)).toMatchObject({
      id: showtime.id,
      status: 'cancelled',
    });
  }
});
