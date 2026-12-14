import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createInMemoryAuthRepository } from '../../src/modules/auth/auth.repository.js';

const ORIGIN = 'http://localhost:5173';

function extractCookie(setCookieHeader, name) {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  const target = cookies.find((c) => c && c.startsWith(`${name}=`));
  if (!target) return null;
  return target.split(';')[0];
}

describe('Auth API integration & security', () => {
  let authRepo;
  let notificationClient;
  let capturedVerifyToken;
  let capturedResetToken;
  let app;

  beforeEach(() => {
    authRepo = createInMemoryAuthRepository();
    capturedVerifyToken = null;
    capturedResetToken = null;
    notificationClient = {
      sendVerificationEmail: vi.fn(async ({ token }) => {
        capturedVerifyToken = token;
        return { delivered: true };
      }),
      sendPasswordResetEmail: vi.fn(async ({ token }) => {
        capturedResetToken = token;
        return { delivered: true };
      }),
    };
    app = createApp({
      authRepo,
      notificationClient,
      dbHealthCheck: async () => true,
      authRateLimitMax: 20,
      globalRateLimitMax: 200,
    });
  });

  async function registerVerifyAndLogin(email = 'tien@cinema.vn', password = 'Password123') {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      email,
      password,
      fullName: 'Nguyễn Hồ Quang Tiến',
      phone: '0912345678',
    });
    expect(regRes.status).toBe(201);
    expect(capturedVerifyToken).toBeTruthy();

    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: capturedVerifyToken });
    expect(verifyRes.status).toBe(200);

    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);

    return {
      accessToken: loginRes.body.data.accessToken,
      refreshCookie: extractCookie(loginRes.headers['set-cookie'], 'refreshToken'),
      setCookieHeader: loginRes.headers['set-cookie'],
      user: loginRes.body.data.user,
    };
  }

  it('completes register -> block unverified login -> verify email -> login -> get/patch me', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'customer@cinema.vn',
      password: 'Password123',
      fullName: 'Khách Hàng A',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user).not.toHaveProperty('password_hash');

    // Duplicate email -> 409
    const dup = await request(app).post('/api/v1/auth/register').send({
      email: 'customer@cinema.vn',
      password: 'Password123',
      fullName: 'Khách Hàng B',
    });
    expect(dup.status).toBe(409);

    // Login before verify -> 403
    const unverifiedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'customer@cinema.vn', password: 'Password123' });
    expect(unverifiedLogin.status).toBe(403);
    expect(unverifiedLogin.body.code).toBe('EMAIL_NOT_VERIFIED');

    // Verify email
    const verify = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: capturedVerifyToken });
    expect(verify.status).toBe(200);

    // Reusing verify token -> 400
    const verifyAgain = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: capturedVerifyToken });
    expect(verifyAgain.status).toBe(400);

    // Login -> sets HttpOnly, SameSite=Strict, Path=/api/v1/auth cookie
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'customer@cinema.vn', password: 'Password123' });
    expect(login.status).toBe(200);
    expect(login.headers['cache-control']).toContain('no-store');
    const rawCookie = login.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(rawCookie).toContain('HttpOnly');
    expect(rawCookie).toContain('SameSite=Strict');
    expect(rawCookie).toContain('Path=/api/v1/auth');

    // GET /me and PATCH /me
    const accessToken = login.body.data.accessToken;
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('customer@cinema.vn');
    expect(meRes.body.data).not.toHaveProperty('password_hash');

    const patchRes = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ fullName: 'Khách Hàng Đã Đổi Tên', phone: '0987654321' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.fullName).toBe('Khách Hàng Đã Đổi Tên');
    expect(patchRes.body.data.phone).toBe('0987654321');
  });

  it('rotates refresh token and revokes entire token family on reuse detection', async () => {
    const session = await registerVerifyAndLogin();

    // First refresh rotates token
    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', session.refreshCookie);
    expect(refresh1.status).toBe(200);
    const rotatedCookie = extractCookie(refresh1.headers['set-cookie'], 'refreshToken');
    expect(rotatedCookie).not.toBe(session.refreshCookie);

    // Replay OLD refresh token -> 401 REFRESH_TOKEN_REUSED
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', session.refreshCookie);
    expect(replay.status).toBe(401);
    expect(replay.body.code).toBe('REFRESH_TOKEN_REUSED');

    // Even the newer rotated token in the same family must now be revoked -> 401
    const afterReuse = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', rotatedCookie);
    expect(afterReuse.status).toBe(401);
  });

  it('blocks CSRF calls to /refresh and /logout from disallowed or missing Origin with 403', async () => {
    const session = await registerVerifyAndLogin();

    const evilRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example')
      .set('Cookie', session.refreshCookie);
    expect(evilRefresh.status).toBe(403);
    expect(['CORS_FORBIDDEN', 'CSRF_ORIGIN_FORBIDDEN']).toContain(evilRefresh.body.code);

    const missingOriginLogout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', session.refreshCookie);
    expect(missingOriginLogout.status).toBe(403);
    expect(missingOriginLogout.body.code).toBe('CSRF_ORIGIN_FORBIDDEN');
  });

  it('revokes refresh tokens on logout, change-password, and reset-password', async () => {
    const session = await registerVerifyAndLogin();

    // Change password revokes existing refresh token
    const changeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword456' });
    expect(changeRes.status).toBe(200);

    const refreshAfterChange = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', session.refreshCookie);
    expect(refreshAfterChange.status).toBe(401);

    // Forgot & reset password
    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'tien@cinema.vn' });
    expect(forgotRes.status).toBe(200);
    expect(capturedResetToken).toBeTruthy();

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: capturedResetToken, newPassword: 'ResetPassword789' });
    expect(resetRes.status).toBe(200);

    // Login with reset password then logout
    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'tien@cinema.vn', password: 'ResetPassword789' });
    expect(login2.status).toBe(200);
    const cookie2 = extractCookie(login2.headers['set-cookie'], 'refreshToken');

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie2);
    expect(logoutRes.status).toBe(200);

    const refreshAfterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie2);
    expect(refreshAfterLogout.status).toBe(401);
  });

  it('rejects alg:none JWT on protected endpoints with 401', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        sub: '11111111-1111-4111-8111-111111111111',
        role: 'admin',
        iss: 'cinema-api',
        aud: 'cinema-web',
        exp: Math.floor(Date.now() / 1000) + 600,
      })
    ).toString('base64url');

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${header}.${payload}.`);
    expect(res.status).toBe(401);
  });

  it('enforces login rate limit (429) and body size limit (413)', async () => {
    const strictApp = createApp({
      authRepo,
      notificationClient,
      authRateLimitMax: 2,
    });

    await request(strictApp)
      .post('/api/v1/auth/login')
      .send({ email: 'x@cinema.vn', password: 'WrongPassword1' });
    await request(strictApp)
      .post('/api/v1/auth/login')
      .send({ email: 'x@cinema.vn', password: 'WrongPassword1' });
    const third = await request(strictApp)
      .post('/api/v1/auth/login')
      .send({ email: 'x@cinema.vn', password: 'WrongPassword1' });
    expect(third.status).toBe(429);

    const oversized = await request(strictApp)
      .post('/api/v1/auth/register')
      .send({
        email: 'big@cinema.vn',
        password: 'Password123',
        fullName: 'A'.repeat(150 * 1024),
      });
    expect(oversized.status).toBe(413);
  });

  it('exposes /healthz and /readyz endpoints', async () => {
    const healthz = await request(app).get('/healthz');
    expect(healthz.status).toBe(200);

    const readyz = await request(app).get('/readyz');
    expect(readyz.status).toBe(200);

    const brokenApp = createApp({
      authRepo,
      notificationClient,
      dbHealthCheck: async () => {
        throw new Error('DB down');
      },
    });
    const notReady = await request(brokenApp).get('/readyz');
    expect(notReady.status).toBe(503);
  });
});
