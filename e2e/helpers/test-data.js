import { randomUUID } from 'node:crypto';
import { seedCatalogIds } from '../../backend/api/seeds/02_catalog.js';
import { test as authTest } from './auth.js';

const adminPath = '/api/v1/admin';
const archivedStatus = { cinemas: 'inactive', rooms: 'inactive', movies: 'archived' };

export function nextShowtimeSlot(now = new Date()) {
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const date = tomorrow.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const startsAt = new Date(`${date}T19:00:00+07:00`).toISOString();
  return { date, startsAt };
}

export function createDataNamespace({ parallelIndex, retry }) {
  const prefix = `e2e-${parallelIndex}-${retry}-${randomUUID()}`;
  let sequence = 0;

  return () => {
    const code = `${prefix}-${++sequence}`;
    return { code, name: `Test ${code}`, email: `${code}@example.test` };
  };
}

async function teardownSetup(cleanup) {
  while (cleanup.length) {
    // Preserve parent resources if cancelling the showtime conflicts with a hold or booking.
    if (!(await cleanup.at(-1)())) return false;
    cleanup.pop();
  }
  return true;
}

export async function apiRequest(context, method, path, options, acceptedStatus) {
  let response;
  try {
    response = await context.request.fetch(path, { ...options, method, maxRedirects: 0 });
  } catch {
    throw new Error(`E2E data request ${method} ${path} could not be completed.`);
  }
  if (!response.ok() && response.status() !== acceptedStatus) {
    throw new Error(`E2E data request ${method} ${path} failed with HTTP ${response.status()}.`);
  }
  return response;
}

export async function responseData(response) {
  try {
    const { data } = await response.json();
    if (data && typeof data === 'object') return data;
  } catch {
    // Keep the response body out of test logs, including on auth endpoints.
  }
  throw new Error('E2E data request returned an invalid JSON payload.');
}

export const test = authTest.extend({
  testData: async ({ loginAs, baseURL }, use, testInfo) => {
    const unique = createDataNamespace(testInfo);
    let adminRequest;
    const pendingSetups = [];
    const adminSetupCleanup = [];
    const cleanupBySetup = [adminSetupCleanup];

    async function connectAdmin() {
      const { context } = await loginAs('admin');
      const refresh = await apiRequest(context, 'POST', '/api/v1/auth/refresh', {
        headers: { origin: new URL(baseURL).origin },
      });
      const { accessToken } = await responseData(refresh);
      if (typeof accessToken !== 'string' || !accessToken.trim()) {
        throw new Error('E2E data setup could not refresh the admin session.');
      }
      const headers = { authorization: `Bearer ${accessToken}` };
      return (method, path, data, acceptedStatus) =>
        apiRequest(context, method, path, { headers, data }, acceptedStatus);
    }

    function registerCleanup(resource, id, cleanup, verifyArchived = false) {
      if (typeof id !== 'string' || !id) {
        throw new Error(`E2E data setup did not receive an ID for ${resource}.`);
      }
      cleanup.push(async () => {
        const request = await (adminRequest ??= connectAdmin());
        const resourcePath = `${adminPath}/${resource}/${id}`;
        const expectedStatus = archivedStatus[resource];
        const response = await request(
          'DELETE',
          resourcePath,
          undefined,
          expectedStatus ? 404 : 409
        );
        if (!verifyArchived && response.status() !== 404) return response.ok();

        const current = await responseData(await request('GET', resourcePath));
        if (current.id !== id || current.status !== expectedStatus) {
          throw new Error(`E2E cleanup could not verify the archived state of ${resourcePath}.`);
        }
        return true;
      });
    }

    async function create(resource, data, cleanup, verifyArchived = false) {
      const request = await (adminRequest ??= connectAdmin());
      const created = await responseData(await request('POST', `${adminPath}/${resource}`, data));
      registerCleanup(resource, created.id, cleanup, verifyArchived);
      return created;
    }

    async function provisionRoomForLayout(cleanup) {
      const cinema = unique();
      const { id: cinemaId } = await create(
        'cinemas',
        {
          name: cinema.name,
          slug: cinema.code,
          address: '1 Nguyễn Huệ',
          city: 'Hồ Chí Minh',
        },
        cleanup,
        true
      );
      return create(
        'rooms',
        {
          cinemaId,
          name: unique().name,
          seats: [{ seatCode: 'A1', rowLabel: 'A', colNumber: 1, seatType: 'standard' }],
        },
        cleanup,
        true
      );
    }

    async function provisionShowtime(
      cleanup,
      {
        cinemaId = seedCatalogIds.cinemas.dongKhoi,
        format = 'imax',
        startsAt = nextShowtimeSlot().startsAt,
        namespaceSuffix = '',
        seatCount = 2,
      }
    ) {
      const identity = unique();
      const start = new Date(startsAt);
      const startsAtIso = start.toISOString();
      const date = start.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
      const movie = await create(
        'movies',
        {
          title: identity.name,
          slug: identity.code + namespaceSuffix,
          durationMinutes: 90,
          language: 'Tiếng Việt',
          status: 'published',
        },
        cleanup
      );
      const room = await create(
        'rooms',
        {
          cinemaId,
          name: identity.name,
          screenType: format === 'imax' ? 'imax' : 'standard',
          seats: Array.from({ length: seatCount }, (_, index) => ({
            colNumber: index + 1,
            rowLabel: 'A',
            seatCode: `A${index + 1}`,
            seatType: 'standard',
          })),
        },
        cleanup
      );
      const showtime = await create(
        'showtimes',
        {
          cinemaId,
          movieId: movie.id,
          roomId: room.id,
          startsAt: startsAtIso,
          format,
          status: 'on_sale',
        },
        cleanup
      );
      return { ...identity, date, movie, room, showtime, teardown: () => teardownSetup(cleanup) };
    }

    async function provisionSchedulingFixtures(cleanup, { namespaceSuffix, finishOnTeardown }) {
      const identity = unique();
      const slug = identity.code + namespaceSuffix;
      const cinema = await create(
        'cinemas',
        { name: identity.name, slug, address: '1 Nguyễn Huệ', city: 'Hồ Chí Minh' },
        cleanup,
        true
      );
      const movie = await create(
        'movies',
        {
          title: identity.name,
          slug,
          durationMinutes: 90,
          language: 'Tiếng Việt',
          status: 'published',
        },
        cleanup,
        true
      );
      const room = await create(
        'rooms',
        {
          cinemaId: cinema.id,
          name: identity.name,
          screenType: 'imax',
          seats: [
            { seatCode: 'A1', rowLabel: 'A', colNumber: 1, seatType: 'standard' },
            { seatCode: 'A2', rowLabel: 'A', colNumber: 2, seatType: 'standard' },
          ],
        },
        cleanup,
        true
      );
      const unitPrice = 135000;
      await create(
        'pricing',
        {
          cinemaId: cinema.id,
          format: 'imax',
          seatType: 'standard',
          unitPrice,
        },
        cleanup
      );

      const request = await (adminRequest ??= connectAdmin());
      const credentials = { email: `${slug}@example.test`, password: `Aa9-${randomUUID()}` };
      const usersPath = '/api/v1/users';
      const manager = await responseData(
        await request('POST', usersPath, {
          ...credentials,
          fullName: identity.name,
          role: 'manager',
          cinemaId: cinema.id,
        })
      );
      cleanup.push(async () => {
        const path = `${usersPath}/${manager.id}`;
        await request('PATCH', path, { isActive: false });
        const user = await responseData(await request('GET', path));
        if (user.id !== manager.id || user.email !== credentials.email || user.isActive !== false) {
          throw new Error('E2E cleanup could not verify fixture manager deactivation.');
        }
        return true;
      });
      cleanup.push(async () => {
        // Discover the UI-created showtime by its unique dependencies even if its response was lost.
        const scope = { cinemaId: cinema.id, movieId: movie.id, roomId: room.id };
        const query = new URLSearchParams(scope);
        const showtimes = await responseData(
          await request('GET', `${adminPath}/showtimes?${query}`)
        );
        for (const showtime of showtimes) {
          if (
            showtime.cinemaId !== cinema.id ||
            showtime.movieId !== movie.id ||
            showtime.roomId !== room.id
          ) {
            throw new Error('E2E cleanup received a showtime outside the fixture scope.');
          }
          const path = `${adminPath}/showtimes/${showtime.id}`;
          let expectedStatus = 'cancelled';
          if (finishOnTeardown && ['started', 'completed'].includes(showtime.status)) {
            // A started show can only finish. A completed show already occupies a terminal state.
            expectedStatus = 'completed';
            if (showtime.status === 'started') {
              await request('PATCH', `${path}/status`, { status: expectedStatus });
            }
          } else {
            await request('DELETE', path);
          }
          const current = await responseData(await request('GET', path));
          if (current.id !== showtime.id || current.status !== expectedStatus) {
            throw new Error(
              `E2E cleanup could not verify fixture showtime status ${expectedStatus}.`
            );
          }
        }
        return true;
      });
      return { cinema, movie, room, manager, credentials, unitPrice };
    }

    function registerFixtureUserCleanup(email, role, cleanup) {
      cleanup.push(async () => {
        const request = await (adminRequest ??= connectAdmin());
        const query = new URLSearchParams({ q: email, role });
        const users = await responseData(await request('GET', `/api/v1/users?${query}`));
        // Registration can persist before the browser receives its response.
        const user = users.find((entry) => entry.email === email && entry.role === role);
        if (!user) return true;
        const path = `/api/v1/users/${user.id}`;
        await request('PATCH', path, { isActive: false });
        const current = await responseData(await request('GET', path));
        if (current.id !== user.id || current.email !== email || current.isActive !== false) {
          throw new Error(`E2E cleanup could not verify fixture ${role} deactivation.`);
        }
        return true;
      });
    }

    function trackRegisteredCustomer(email) {
      const cleanup = [];
      cleanupBySetup.push(cleanup);
      registerFixtureUserCleanup(email, 'customer', cleanup);
    }

    async function provisionCheckinStaff(cleanup, cinemaId) {
      const identity = unique();
      const slug = `${identity.code}-task16-checkin`;
      const assignedCinemaId =
        cinemaId ??
        (
          await create(
            'cinemas',
            { name: identity.name, slug, address: '1 Nguyễn Huệ', city: 'Hồ Chí Minh' },
            cleanup,
            true
          )
        ).id;
      const credentials = { email: `${slug}@example.test`, password: `Aa9-${randomUUID()}` };
      registerFixtureUserCleanup(credentials.email, 'staff', cleanup);
      const request = await (adminRequest ??= connectAdmin());
      const user = await responseData(
        await request('POST', '/api/v1/users', {
          ...credentials,
          fullName: identity.name,
          role: 'staff',
          cinemaId: assignedCinemaId,
        })
      );
      return { user, credentials };
    }

    async function provisionHistoryShowtime(cleanup, namespaceSuffix) {
      const identity = unique();
      const cinema = await create(
        'cinemas',
        {
          name: identity.name,
          slug: identity.code + namespaceSuffix,
          address: '1 Nguyễn Huệ',
          city: 'Hồ Chí Minh',
        },
        cleanup,
        true
      );
      const unitPrice = 137000;
      await create(
        'pricing',
        {
          cinemaId: cinema.id,
          format: 'imax',
          seatType: 'standard',
          unitPrice,
        },
        cleanup
      );
      const fixture = await provisionShowtime(cleanup, {
        cinemaId: cinema.id,
        namespaceSuffix,
      });
      return {
        ...fixture,
        unitPrice,
        beforeTeardown(action) {
          cleanup.push(async () => {
            await action();
            return true;
          });
        },
      };
    }

    const cleanupErrors = [];
    try {
      await use({
        unique,
        async getAdminUser(id) {
          const request = await (adminRequest ??= connectAdmin());
          return responseData(await request('GET', `/api/v1/users/${id}`));
        },
        trackRegisteredCustomer,
        createCheckinStaff(cinemaId) {
          const cleanup = [];
          cleanupBySetup.push(cleanup);
          const setup = provisionCheckinStaff(cleanup, cinemaId);
          pendingSetups.push(setup);
          return setup;
        },
        async getAdminBooking(id) {
          const request = await (adminRequest ??= connectAdmin());
          return responseData(await request('GET', `${adminPath}/bookings/${id}`));
        },
        async cancelAdminBooking(id, reason, acceptedStatus) {
          const request = await (adminRequest ??= connectAdmin());
          return request('POST', `${adminPath}/bookings/${id}/cancel`, { reason }, acceptedStatus);
        },
        async createHistoryCustomer({ namespaceSuffix = '-task11' } = {}) {
          const identity = unique();
          const credentials = {
            email: `${identity.code}${namespaceSuffix}@example.test`,
            password: `Aa9-${randomUUID()}`,
          };
          trackRegisteredCustomer(credentials.email);
          const request = await (adminRequest ??= connectAdmin());
          const user = await responseData(
            await request('POST', '/api/v1/users', {
              ...credentials,
              fullName: identity.name,
              role: 'customer',
            })
          );
          return { user, credentials };
        },
        createHistoryShowtime({ namespaceSuffix = '-task11' } = {}) {
          const cleanup = [];
          cleanupBySetup.push(cleanup);
          const setup = provisionHistoryShowtime(cleanup, namespaceSuffix);
          pendingSetups.push(setup);
          return setup;
        },
        createSchedulingFixtures({ namespaceSuffix = '-task09', finishOnTeardown = false } = {}) {
          const cleanup = [];
          cleanupBySetup.push(cleanup);
          const setup = provisionSchedulingFixtures(cleanup, { namespaceSuffix, finishOnTeardown });
          pendingSetups.push(setup);
          return setup;
        },
        async getAdminShowtime(id) {
          const request = await (adminRequest ??= connectAdmin());
          return responseData(await request('GET', `${adminPath}/showtimes/${id}`));
        },
        async getPricingRules(scope) {
          const request = await (adminRequest ??= connectAdmin());
          const query = new URLSearchParams(scope);
          return responseData(await request('GET', `${adminPath}/pricing?${query}`));
        },
        async createPricingCinema({ format, seatType }) {
          const cleanup = [];
          cleanupBySetup.push(cleanup);
          const identity = unique();
          const cinema = await create(
            'cinemas',
            {
              name: identity.name,
              slug: `${identity.code}-task08`,
              address: '1 Nguyễn Huệ',
              city: 'Hồ Chí Minh',
            },
            cleanup,
            true
          );
          cleanup.push(async () => {
            const request = await (adminRequest ??= connectAdmin());
            const query = new URLSearchParams({ cinemaId: cinema.id, format, seatType });
            const path = `${adminPath}/pricing?${query}`;
            const rules = await responseData(await request('GET', path));
            for (const rule of rules) {
              if (
                rule.cinemaId === cinema.id &&
                rule.format === format &&
                rule.seatType === seatType
              ) {
                await request('DELETE', `${adminPath}/pricing/${rule.id}`);
              }
            }
            if ((await responseData(await request('GET', path))).length) {
              throw new Error('E2E cleanup could not verify pricing rule deletion.');
            }
            return true;
          });
          return cinema;
        },
        async getAdminConcession(id) {
          const request = await (adminRequest ??= connectAdmin());
          return responseData(await request('GET', `${adminPath}/concessions/${id}`));
        },
        trackAdminConcession(name) {
          cleanupBySetup.push([
            async () => {
              const request = await (adminRequest ??= connectAdmin());
              const base = `${adminPath}/concessions`;
              let page = 1;
              let total;
              do {
                const response = await request('GET', `${base}?page=${page}&pageSize=100`);
                const { data, meta } = await response.json();
                total = meta.total;
                for (const item of data) {
                  if (item.name !== name || !item.active) continue;
                  const path = `${base}/${item.id}`;
                  await request('DELETE', path);
                  const stored = await responseData(await request('GET', path));
                  if (stored.id !== item.id || stored.name !== name || stored.active !== false) {
                    throw new Error('E2E cleanup could not verify concession deactivation.');
                  }
                }
              } while (page++ * 100 < total);
              return true;
            },
          ]);
        },
        async getAdminMovie(id) {
          const request = await (adminRequest ??= connectAdmin());
          return responseData(await request('GET', `${adminPath}/movies/${id}`));
        },
        trackAdminMovie({ title, slug }) {
          cleanupBySetup.push([
            async () => {
              // Match the namespaced identity even if the UI submit response was lost.
              const request = await (adminRequest ??= connectAdmin());
              const query = new URLSearchParams({ q: title });
              const movies = await responseData(
                await request('GET', `${adminPath}/movies?${query}`)
              );
              const cleanup = [];
              for (const movie of movies) {
                if (movie.title === title && movie.slug === slug) {
                  registerCleanup('movies', movie.id, cleanup, true);
                }
              }
              return teardownSetup(cleanup);
            },
          ]);
        },
        trackAdminSetup(resource, id) {
          if (resource !== 'cinemas' && resource !== 'rooms') {
            throw new Error(`Unsupported E2E admin setup resource: ${resource}.`);
          }
          registerCleanup(resource, id, adminSetupCleanup, true);
        },
        createRoomForLayout() {
          const cleanup = [];
          cleanupBySetup.push(cleanup);
          const setup = provisionRoomForLayout(cleanup);
          pendingSetups.push(setup);
          return setup;
        },
        createShowtime(options = {}) {
          const cleanup = [];
          cleanupBySetup.push(cleanup);
          const setup = provisionShowtime(cleanup, options);
          pendingSetups.push(setup);
          return setup;
        },
      });
    } finally {
      await Promise.allSettled(pendingSetups);
      for (const cleanup of cleanupBySetup) {
        try {
          await teardownSetup(cleanup);
        } catch (error) {
          cleanupErrors.push(error);
        }
      }
    }
    if (cleanupErrors.length) {
      throw new AggregateError(cleanupErrors, 'E2E data cleanup failed.');
    }
  },
});
