import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { authenticate } from '../../src/middlewares/authenticate.js';
import { assertOwnershipOr404, authorize, scopeToCinema } from '../../src/middlewares/authorize.js';
import { createInMemoryAuthRepository } from '../../src/modules/auth/auth.repository.js';
import { createInMemoryUsersRepository } from '../../src/modules/users/users.repository.js';
import { signAccessToken } from '../../src/utils/jwt.js';

const CINEMA_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CINEMA_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('Security checklist (PDF §3.1) integration tests', () => {
  let app;
  let adminToken;
  let managerAToken;
  let customerAToken;
  let customerBToken;

  beforeEach(async () => {
    const authRepo = createInMemoryAuthRepository();
    const usersRepo = createInMemoryUsersRepository({ sharedStore: authRepo._store });

    app = createApp({
      authRepo,
      usersRepo,
      extraRoutes: (expressApp) => {
        // Test route for scopeToCinema
        expressApp.patch(
          '/api/v1/_test/cinemas/:cinemaId/showtimes',
          authenticate,
          authorize('admin', 'manager'),
          scopeToCinema((req) => req.params.cinemaId),
          (req, res) =>
            res.status(200).json({ data: { scopedCinemaId: req.scopedCinemaId ?? null } })
        );

        // Test route for anti-IDOR
        expressApp.get('/api/v1/_test/bookings/:ownerId', authenticate, (req, res, next) => {
          try {
            assertOwnershipOr404(req.params.ownerId, req.user, 'đơn đặt chỗ');
            return res.status(200).json({ data: { ownerId: req.params.ownerId } });
          } catch (err) {
            return next(err);
          }
        });

        // Test route for 500 internal error sanitization
        expressApp.get('/api/v1/_test/boom', () => {
          throw new Error('FATAL: password authentication failed for user "postgres"');
        });
      },
    });

    adminToken = await signAccessToken({
      id: '11111111-1111-4111-8111-111111111111',
      role: 'admin',
      cinemaId: null,
      email: 'admin@cinema.vn',
    });
    managerAToken = await signAccessToken({
      id: '22222222-2222-4222-8222-222222222222',
      role: 'manager',
      cinemaId: CINEMA_A,
      email: 'managerA@cinema.vn',
    });
    customerAToken = await signAccessToken({
      id: '33333333-3333-4333-8333-333333333333',
      role: 'customer',
      cinemaId: null,
      email: 'customerA@cinema.vn',
    });
    customerBToken = await signAccessToken({
      id: '44444444-4444-4444-8444-444444444444',
      role: 'customer',
      cinemaId: null,
      email: 'customerB@cinema.vn',
    });
  });

  it('blocks customer and manager from admin-only /api/v1/users with 403', async () => {
    const custRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(custRes.status).toBe(403);

    const mgrRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(mgrRes.status).toBe(403);
  });

  it('enforces scopeToCinema: manager of cinema A cannot modify cinema B (403)', async () => {
    const ownCinema = await request(app)
      .patch(`/api/v1/_test/cinemas/${CINEMA_A}/showtimes`)
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(ownCinema.status).toBe(200);
    expect(ownCinema.body.data.scopedCinemaId).toBe(CINEMA_A);

    const otherCinema = await request(app)
      .patch(`/api/v1/_test/cinemas/${CINEMA_B}/showtimes`)
      .set('Authorization', `Bearer ${managerAToken}`);
    expect(otherCinema.status).toBe(403);
    expect(otherCinema.body.code).toBe('CINEMA_SCOPE_FORBIDDEN');

    const adminAny = await request(app)
      .patch(`/api/v1/_test/cinemas/${CINEMA_B}/showtimes`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAny.status).toBe(200);
  });

  it('prevents IDOR by returning 404 when accessing another user resource', async () => {
    const own = await request(app)
      .get('/api/v1/_test/bookings/33333333-3333-4333-8333-333333333333')
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(own.status).toBe(200);

    const other = await request(app)
      .get('/api/v1/_test/bookings/33333333-3333-4333-8333-333333333333')
      .set('Authorization', `Bearer ${customerBToken}`);
    expect(other.status).toBe(404);
  });

  it('blocks SQL injection in sort parameter and handles SQLi text safely in q', async () => {
    const sqliSort = await request(app)
      .get("/api/v1/users?sort=' OR 1=1 --")
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sqliSort.status).toBe(422);

    const sqliQ = await request(app)
      .get("/api/v1/users?q=' OR 1=1 --")
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sqliQ.status).toBe(200);
    expect(sqliQ.body.data).toEqual([]);
  });

  it('sets helmet security headers and hides stack traces / DB details on 500', async () => {
    const res = await request(app).get('/api/v1/_test/boom');
    expect(res.status).toBe(500);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(JSON.stringify(res.body)).not.toContain('postgres');
    expect(JSON.stringify(res.body)).not.toContain('stack');
  });
});
