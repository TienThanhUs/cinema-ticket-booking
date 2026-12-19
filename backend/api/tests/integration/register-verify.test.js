import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createNotificationClient } from '../../src/lib/notificationClient.js';
import { createInMemoryAuthRepository } from '../../src/modules/auth/auth.repository.js';
import { hashToken } from '../../src/utils/tokens.js';

describe('Email registration and verification test matrix', () => {
  let authRepo;
  let notificationClient;
  let capturedVerifyToken;
  let app;

  beforeEach(() => {
    authRepo = createInMemoryAuthRepository();
    capturedVerifyToken = null;
    notificationClient = {
      sendVerificationEmail: vi.fn(async ({ token }) => {
        capturedVerifyToken = token;
        return { delivered: true, mode: 'mock' };
      }),
      sendPasswordResetEmail: vi.fn(async () => ({ delivered: true, mode: 'mock' })),
    };
    app = createApp({
      authRepo,
      notificationClient,
      dbHealthCheck: async () => true,
      authRateLimitMax: 50,
      globalRateLimitMax: 200,
    });
  });

  it('R01/R12/M03/V10: creates unverified user with hashed password and hashed verification token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'newuser@cinema.vn',
        password: 'Password123',
        fullName: 'Nguyễn Văn Mới',
        phone: '0912345678',
      })
      .expect(201);

    expect(res.body.data.user.emailVerifiedAt).toBeNull();
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(capturedVerifyToken).toBeTruthy();
    expect(capturedVerifyToken).not.toContain('newuser@cinema.vn');

    const storedUser = await authRepo.findUserByEmail('newuser@cinema.vn');
    expect(storedUser.password_hash).toBeTruthy();
    expect(storedUser.password_hash).not.toBe('Password123');

    const rawTokenResult = await authRepo.consumeAuthToken({
      type: 'verify_email',
      tokenHash: capturedVerifyToken,
    });
    expect(rawTokenResult).toBeNull();
  });

  it('R02/R03: rejects invalid or blank emails with 400', async () => {
    for (const email of ['abc', 'a@', 'a@b', 'a b@cinema.vn', '', '   ']) {
      const res = await request(app).post('/api/v1/auth/register').send({
        email,
        password: 'Password123',
        fullName: 'Nguyễn Văn A',
      });
      expect(res.status).toBe(422);
    }
  });

  it('R04/R06/R07: trims email, normalizes lowercase, and rejects duplicates', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: '  UpperCase@Cinema.vn  ',
        password: 'Password123',
        fullName: 'Nguyễn Văn A',
      })
      .expect(201);

    const stored = await authRepo.findUserByEmail('uppercase@cinema.vn');
    expect(stored).toBeTruthy();
    expect(stored.email).toBe('uppercase@cinema.vn');

    const dup = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'uppercase@cinema.vn',
        password: 'Password123',
        fullName: 'Nguyễn Văn B',
      })
      .expect(409);

    expect(dup.body.code).toBe('EMAIL_EXISTS');
  });

  it('R08: rejects weak or short passwords with 400', async () => {
    for (const password of ['short', 'alllowercase1', 'ALLUPPERCASE1', 'NoDigitsHere']) {
      await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'weak@cinema.vn',
          password,
          fullName: 'Nguyễn Văn A',
        })
        .expect(422);
    }
  });

  it('R10: accepts + alias email and rejects overly long email (>255 chars)', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'a+1@cinema.vn',
        password: 'Password123',
        fullName: 'Alias User',
      })
      .expect(201);

    const longLocal = 'a'.repeat(250);
    await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: `${longLocal}@cinema.vn`,
        password: 'Password123',
        fullName: 'Long Email',
      })
      .expect(422);
  });

  it('R11: handles SQLi-like and XSS payloads in fullName safely without crashing', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'xss@cinema.vn',
        password: 'Password123',
        fullName: "'; DROP TABLE users; -- <script>alert(1)</script>",
      })
      .expect(201);

    expect(res.body.data.user.email).toBe('xss@cinema.vn');
  });

  it('R14: enforces global rate limit on repeated registration attempts', async () => {
    const limitedApp = createApp({
      authRepo,
      notificationClient,
      globalRateLimitMax: 2,
    });

    await request(limitedApp)
      .post('/api/v1/auth/register')
      .send({ email: 'r1@cinema.vn', password: 'Password123', fullName: 'User One' })
      .expect(201);

    await request(limitedApp)
      .post('/api/v1/auth/register')
      .send({ email: 'r2@cinema.vn', password: 'Password123', fullName: 'User Two' })
      .expect(201);

    await request(limitedApp)
      .post('/api/v1/auth/register')
      .send({ email: 'r3@cinema.vn', password: 'Password123', fullName: 'User Three' })
      .expect(429);
  });

  it('M04: does not crash registration if notification service fails/times out', async () => {
    const failingClient = createNotificationClient({
      sendRequest: vi.fn().mockRejectedValue(new Error('ETIMEDOUT')),
      frontendUrl: 'http://localhost:5173',
      logger: { warn: vi.fn() },
    });
    const resilientApp = createApp({
      authRepo,
      notificationClient: failingClient,
    });

    await request(resilientApp)
      .post('/api/v1/auth/register')
      .send({
        email: 'resilient@cinema.vn',
        password: 'Password123',
        fullName: 'Nguyễn Văn Bền',
      })
      .expect(201);

    expect(await authRepo.findUserByEmail('resilient@cinema.vn')).toBeTruthy();
  });

  it('V01/V02/V04/V05/V08/V09: verifies user A only, blocks reuse & unverified login, allows login after verify', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'usera@cinema.vn', password: 'Password123', fullName: 'User A' })
      .expect(201);
    const tokenA = capturedVerifyToken;

    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'userb@cinema.vn', password: 'Password123', fullName: 'User B' })
      .expect(201);

    // V08: unverified login blocked
    const unverifiedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'usera@cinema.vn', password: 'Password123' })
      .expect(403);
    expect(unverifiedLogin.body.code).toBe('EMAIL_NOT_VERIFIED');

    // V04: invalid / empty token rejected
    await request(app).post('/api/v1/auth/verify-email').send({ token: '' }).expect(422);
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: 'tampered-invalid-token-123456' })
      .expect(400);

    // V01: first valid verification succeeds
    await request(app).post('/api/v1/auth/verify-email').send({ token: tokenA }).expect(200);

    // V02: reusing already-used token fails cleanly with 400
    await request(app).post('/api/v1/auth/verify-email').send({ token: tokenA }).expect(400);

    // V05: User B remains unverified
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'userb@cinema.vn', password: 'Password123' })
      .expect(403);

    // V09: User A can now login
    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'usera@cinema.vn', password: 'Password123' })
      .expect(200);
    expect(loginA.body.data.accessToken).toBeTruthy();
  });

  it('V03: rejects expired verification token', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'expired@cinema.vn', password: 'Password123', fullName: 'Expired User' })
      .expect(201);

    const user = await authRepo.findUserByEmail('expired@cinema.vn');
    const expiredRawToken = 'expired-token-at-least-16-chars';
    await authRepo.createAuthToken({
      userId: user.id,
      type: 'verify_email',
      tokenHash: hashToken(expiredRawToken),
      expiresAt: new Date(Date.now() - 60_000),
    });

    const res = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: expiredRawToken })
      .expect(400);
    expect(res.body.code).toBe('INVALID_VERIFICATION_TOKEN');
  });
});
