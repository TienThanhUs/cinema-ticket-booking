import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createInMemoryAuthRepository } from '../../src/modules/auth/auth.repository.js';
import { createInMemoryReportsRepository } from '../../src/modules/reports/reports.repository.js';
import { createInMemoryUsersRepository } from '../../src/modules/users/users.repository.js';
import { signAccessToken } from '../../src/utils/jwt.js';

const CINEMA_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CINEMA_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('Reports API integration & RBAC', () => {
  let app;
  let adminToken;
  let managerAToken;
  let staffToken;
  let customerToken;

  beforeEach(async () => {
    const authRepo = createInMemoryAuthRepository();
    const usersRepo = createInMemoryUsersRepository({ sharedStore: authRepo._store });
    const reportsRepo = createInMemoryReportsRepository();

    app = createApp({ authRepo, usersRepo, reportsRepo });

    adminToken = await signAccessToken({
      id: '10000000-0000-4000-8000-000000000001',
      role: 'admin',
      cinemaId: null,
      email: 'admin@cinema.vn',
    });
    managerAToken = await signAccessToken({
      id: '10000000-0000-4000-8000-000000000002',
      role: 'manager',
      cinemaId: CINEMA_A,
      email: 'manager@cinema.vn',
    });
    staffToken = await signAccessToken({
      id: '10000000-0000-4000-8000-000000000003',
      role: 'staff',
      cinemaId: CINEMA_A,
      email: 'staff@cinema.vn',
    });
    customerToken = await signAccessToken({
      id: '10000000-0000-4000-8000-000000000004',
      role: 'customer',
      cinemaId: null,
      email: 'customer@cinema.vn',
    });
  });

  it('allows admin to query overview, revenue, and occupancy across all cinemas', async () => {
    const overview = await request(app)
      .get('/api/v1/reports/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data.totalRevenue).toBeGreaterThan(0);
    expect(overview.body.data.topCinemas).toHaveLength(2);

    const revenue = await request(app)
      .get('/api/v1/reports/revenue?groupBy=day&from=2026-12-05&to=2026-12-08')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(revenue.status).toBe(200);
    expect(revenue.body.data.series.length).toBeGreaterThan(0);

    const occupancy = await request(app)
      .get('/api/v1/reports/occupancy')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(occupancy.status).toBe(200);
    expect(occupancy.body.data.averageOccupancyRate).toBeGreaterThan(0);
  });

  it('scopes manager automatically to their assigned cinema and blocks cross-cinema query (403)', async () => {
    const ownOverview = await request(app)
      .get('/api/v1/reports/overview')
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(ownOverview.status).toBe(200);
    expect(ownOverview.body.data.topCinemas).toHaveLength(1);
    expect(ownOverview.body.data.topCinemas[0].cinemaId).toBe(CINEMA_A);

    const crossCinema = await request(app)
      .get(`/api/v1/reports/revenue?cinemaId=${CINEMA_B}`)
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(crossCinema.status).toBe(403);
    expect(crossCinema.body.code).toBe('CINEMA_SCOPE_FORBIDDEN');
  });

  it('blocks staff, customer, and unauthenticated requests (401/403)', async () => {
    const unauth = await request(app).get('/api/v1/reports/overview');
    expect(unauth.status).toBe(401);

    const staffRes = await request(app)
      .get('/api/v1/reports/overview')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRes.status).toBe(403);

    const customerRes = await request(app)
      .get('/api/v1/reports/overview')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerRes.status).toBe(403);
  });

  it('validates date range and groupBy query parameters (422)', async () => {
    const invertedRange = await request(app)
      .get('/api/v1/reports/revenue?from=2026-12-20&to=2026-12-10')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invertedRange.status).toBe(422);

    const badGroupBy = await request(app)
      .get('/api/v1/reports/revenue?groupBy=year')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badGroupBy.status).toBe(422);
  });
});
