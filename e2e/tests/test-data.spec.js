import { expect } from '@playwright/test';
import { seedCatalogIds } from '../../backend/api/seeds/02_catalog.js';
import { createDataNamespace, nextShowtimeSlot, test as dataTest } from '../helpers/test-data.js';

const test = dataTest.extend({
  admin: async ({ loginAs, baseURL }, use) => {
    const { context } = await loginAs('admin');
    const refresh = await context.request.post('/api/v1/auth/refresh', {
      headers: { origin: new URL(baseURL).origin },
      maxRedirects: 0,
    });
    expect(refresh.status()).toBe(200);
    const { accessToken } = (await refresh.json()).data;

    await use(async (method, resource, id) => {
      const path = `/api/v1/admin/${resource}/${id}`;
      try {
        return await context.request.fetch(path, {
          method,
          headers: { authorization: `Bearer ${accessToken}` },
          maxRedirects: 0,
        });
      } catch {
        throw new Error(`Test admin request ${method} ${path} could not be completed.`);
      }
    });
  },
});

async function publicShowtimes(request, { movie, date }) {
  const response = await request.get('/api/v1/showtimes', {
    params: { movieId: movie.id, dateFrom: date, dateTo: date },
  });
  expect(response.status()).toBe(200);
  return (await response.json()).data;
}

async function expectAdminStates(admin, setup, statuses) {
  for (const [resource, record] of Object.entries({
    showtimes: setup.showtime,
    rooms: setup.room,
    movies: setup.movie,
  })) {
    const response = await admin('GET', resource, record.id);
    expect(response.status()).toBe(200);
    expect((await response.json()).data).toMatchObject({
      id: record.id,
      status: statuses[resource],
    });
  }
}

async function expectCleanedUp(admin, request, setup) {
  await expectAdminStates(admin, setup, {
    showtimes: 'cancelled',
    rooms: 'inactive',
    movies: 'archived',
  });
  expect(await publicShowtimes(request, setup)).toEqual([]);
  expect((await request.get(`/api/v1/movies/${setup.movie.id}`)).status()).toBe(404);
}

test('showtime dates roll over at midnight in Ho Chi Minh City', () => {
  expect(nextShowtimeSlot(new Date('2026-12-31T16:59:59Z'))).toEqual({
    date: '2027-01-01',
    startsAt: '2027-01-01T12:00:00.000Z',
  });
  expect(nextShowtimeSlot(new Date('2026-12-31T17:00:00Z'))).toEqual({
    date: '2027-01-02',
    startsAt: '2027-01-02T12:00:00.000Z',
  });
});

test('each creation and retry gets a distinct data namespace', () => {
  const attempt = createDataNamespace({ parallelIndex: 0, retry: 0 });
  const retry = createDataNamespace({ parallelIndex: 0, retry: 1 });
  const first = attempt();
  const second = attempt();
  const retried = retry();
  const newRun = createDataNamespace({ parallelIndex: 0, retry: 0 })();

  expect(first.code).toMatch(/^e2e-0-0-.+-1$/);
  expect(second.code).toBe(first.code.replace(/-1$/, '-2'));
  expect(retried.code).toMatch(/^e2e-0-1-.+-1$/);
  for (const key of ['code', 'name', 'email']) {
    expect(new Set([first[key], second[key], retried[key], newRun[key]]).size).toBe(4);
  }
});

test('two independent API setups create and clean up bookable showtimes', async ({
  admin,
  request,
  testData,
}) => {
  const setups = await Promise.all([testData.createShowtime(), testData.createShowtime()]);
  const [first, second] = setups;
  expect(first.name).not.toBe(second.name);
  expect(first.code).not.toBe(second.code);
  expect(first.email).not.toBe(second.email);
  expect(first.movie.id).not.toBe(second.movie.id);
  expect(first.room.id).not.toBe(second.room.id);
  expect(first.showtime.id).not.toBe(second.showtime.id);

  const seatIds = new Set();
  for (const setup of setups) {
    const { name, code, movie, room, showtime } = setup;
    expect(movie).toMatchObject({ title: name, slug: code, status: 'published' });
    expect(room).toMatchObject({ name, cinemaId: seedCatalogIds.cinemas.dongKhoi });
    expect(showtime).toMatchObject({
      cinemaId: seedCatalogIds.cinemas.dongKhoi,
      status: 'on_sale',
    });
    expect(Date.parse(showtime.startsAt)).toBeGreaterThan(Date.now());
    const publicMovie = await request.get(`/api/v1/movies/${movie.id}`);
    expect(publicMovie.status()).toBe(200);
    expect((await publicMovie.json()).data.id).toBe(movie.id);
    expect(await publicShowtimes(request, setup)).toEqual([
      expect.objectContaining({
        id: showtime.id,
        roomId: room.id,
        cinemaId: seedCatalogIds.cinemas.dongKhoi,
        status: 'on_sale',
        seatCount: 2,
      }),
    ]);

    const seatMap = await request.get(`/api/v1/showtimes/${showtime.id}/seats`);
    expect(seatMap.status()).toBe(200);
    const { seats } = (await seatMap.json()).data;
    expect(seats).toHaveLength(2);
    for (const seat of seats) {
      expect(seat.status).toBe('available');
      seatIds.add(seat.id);
    }
  }
  expect(seatIds.size).toBe(4);

  for (const setup of setups) {
    expect(await setup.teardown()).toBe(true);
    await expectCleanedUp(admin, request, setup);
  }
});

test('teardown continues when a fixture room or movie is already archived', async ({
  admin,
  request,
  testData,
}) => {
  const [roomArchived, movieArchived] = await Promise.all([
    testData.createShowtime(),
    testData.createShowtime(),
  ]);
  try {
    expect((await admin('DELETE', 'rooms', roomArchived.room.id)).status()).toBe(204);
    expect((await admin('DELETE', 'movies', movieArchived.movie.id)).status()).toBe(204);

    for (const setup of [roomArchived, movieArchived]) {
      expect(await setup.teardown()).toBe(true);
      await expectCleanedUp(admin, request, setup);
    }
  } finally {
    // Keep this case self-cleaning even if room teardown regresses and skips the movie.
    await admin('DELETE', 'movies', roomArchived.movie.id);
  }
});

test('a real seat hold blocks teardown until the hold is released', async ({
  admin,
  request,
  testData,
}) => {
  const setup = await testData.createShowtime();
  const { id: showtimeId } = setup.showtime;
  const seatMap = await request.get(`/api/v1/showtimes/${showtimeId}/seats`);
  expect(seatMap.status()).toBe(200);
  const { seats } = (await seatMap.json()).data;
  const held = await request.post('/api/v1/seat-holds', {
    data: { showtimeId, seatIds: seats.map((seat) => seat.id) },
  });
  expect(held.status()).toBe(201);
  const { holdId, holdToken } = (await held.json()).data;

  try {
    expect((await admin('DELETE', 'showtimes', showtimeId)).status()).toBe(409);
    expect(await setup.teardown()).toBe(false);
    await expectAdminStates(admin, setup, {
      showtimes: 'on_sale',
      rooms: 'active',
      movies: 'published',
    });
  } finally {
    const release = await request.delete(`/api/v1/seat-holds/${holdId}`, {
      headers: { 'x-hold-token': holdToken },
    });
    expect(release.status()).toBe(200);
    expect((await release.json()).data.status).toBe('released');
    expect(await setup.teardown()).toBe(true);
  }
  await expectCleanedUp(admin, request, setup);
});
