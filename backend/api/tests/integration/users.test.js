import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createInMemoryAuthRepository } from '../../src/modules/auth/auth.repository.js';
import { createInMemoryUsersRepository } from '../../src/modules/users/users.repository.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { hashPassword } from '../../src/utils/password.js';

const ORIGIN = 'http://localhost:5173';
const CINEMA_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CINEMA_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function extractCookie(setCookieHeader, name) {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  const target = cookies.find((c) => c && c.startsWith(`${name}=`));
  return target ? target.split(';')[0] : null;
}

describe('Users management API (Admin)', () => {
  let authRepo;
  let usersRepo;
  let app;
  let adminUser;
  let adminToken;
  let customerUser;

  beforeEach(async () => {
    const passwordHash = await hashPassword('Password123');
    authRepo = createInMemoryAuthRepository({
      initialUsers: [
        {
          id: '10000000-0000-4000-8000-000000000001',
          email: 'admin@cinema.vn',
          password_hash: passwordHash,
          full_name: 'Quản Trị Viên',
          role: 'admin',
          email_verified_at: new Date().toISOString(),
          is_active: true,
        },
        {
          id: '10000000-0000-4000-8000-000000000002',
          email: 'customer@cinema.vn',
          password_hash: passwordHash,
          full_name: 'Khách Hàng Một',
          phone: '0911111111',
          role: 'customer',
          email_verified_at: new Date().toISOString(),
          is_active: true,
        },
        {
          id: '10000000-0000-4000-8000-000000000003',
          email: 'manager@cinema.vn',
          password_hash: passwordHash,
          full_name: 'Quản Lý Rạp A',
          role: 'manager',
          cinema_id: CINEMA_A,
          email_verified_at: new Date().toISOString(),
          is_active: true,
        },
      ],
    });
    usersRepo = createInMemoryUsersRepository({ sharedStore: authRepo._store });
    app = createApp({ authRepo, usersRepo, authRateLimitMax: 50, globalRateLimitMax: 500 });

    adminUser = await authRepo.findUserByEmail('admin@cinema.vn');
    customerUser = await authRepo.findUserByEmail('customer@cinema.vn');
    adminToken = await signAccessToken({
      id: adminUser.id,
      role: 'admin',
      cinemaId: null,
      email: adminUser.email,
    });
  });

  it('lists users with pagination, search, role filter, and safe sorting', async () => {
    const res = await request(app)
      .get('/api/v1/users?page=1&pageSize=2&sort=fullName&order=asc')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 2, total: 3, totalPages: 2 });
    expect(res.body.data[0]).not.toHaveProperty('password_hash');

    const byRole = await request(app)
      .get('/api/v1/users?role=manager')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byRole.status).toBe(200);
    expect(byRole.body.data).toHaveLength(1);
    expect(byRole.body.data[0].email).toBe('manager@cinema.vn');

    const bySearch = await request(app)
      .get('/api/v1/users?q=0911111111')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(bySearch.status).toBe(200);
    expect(bySearch.body.data).toHaveLength(1);
    expect(bySearch.body.data[0].email).toBe('customer@cinema.vn');
  });

  it('creates staff user with cinemaId and rejects missing cinemaId or duplicate email', async () => {
    const missingCinema = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'staff1@cinema.vn',
        password: 'Password123',
        fullName: 'Nhân Viên Soát Vé',
        role: 'staff',
      });
    expect(missingCinema.status).toBe(422);

    const created = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'staff1@cinema.vn',
        password: 'Password123',
        fullName: 'Nhân Viên Soát Vé',
        role: 'staff',
        cinemaId: CINEMA_A,
      });
    expect(created.status).toBe(201);
    expect(created.body.data.role).toBe('staff');
    expect(created.body.data.cinemaId).toBe(CINEMA_A);
    expect(created.body.data).not.toHaveProperty('password_hash');

    const duplicate = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'staff1@cinema.vn',
        password: 'Password123',
        fullName: 'Nhân Viên Trùng',
        role: 'staff',
        cinemaId: CINEMA_A,
      });
    expect(duplicate.status).toBe(409);
  });

  it('gets user by id and returns 404 for unknown id / 422 for invalid uuid', async () => {
    const ok = await request(app)
      .get(`/api/v1/users/${customerUser.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.data.email).toBe('customer@cinema.vn');

    const notFound = await request(app)
      .get('/api/v1/users/99999999-9999-4999-8999-999999999999')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(notFound.status).toBe(404);

    const badUuid = await request(app)
      .get('/api/v1/users/not-a-uuid')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badUuid.status).toBe(422);
  });

  it('locks a user account and immediately revokes all their active refresh tokens', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'customer@cinema.vn', password: 'Password123' });
    expect(loginRes.status).toBe(200);
    const refreshCookie = extractCookie(loginRes.headers['set-cookie'], 'refreshToken');

    const lockRes = await request(app)
      .patch(`/api/v1/users/${customerUser.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.data.isActive).toBe(false);

    // Existing refresh token must now be revoked -> 401
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', refreshCookie);
    expect(refreshRes.status).toBe(401);

    // Subsequent login must be blocked -> 403 ACCOUNT_LOCKED
    const blockedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'customer@cinema.vn', password: 'Password123' });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('prevents admin from self-locking and enforces cinemaId when promoting to manager', async () => {
    const selfLock = await request(app)
      .patch(`/api/v1/users/${adminUser.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(selfLock.status).toBe(400);
    expect(selfLock.body.code).toBe('CANNOT_LOCK_SELF');

    const promoteNoCinema = await request(app)
      .patch(`/api/v1/users/${customerUser.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'manager' });
    expect(promoteNoCinema.status).toBe(422);

    const promoteOk = await request(app)
      .patch(`/api/v1/users/${customerUser.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'manager', cinemaId: CINEMA_B });
    expect(promoteOk.status).toBe(200);
    expect(promoteOk.body.data.role).toBe('manager');
    expect(promoteOk.body.data.cinemaId).toBe(CINEMA_B);
  });
});
