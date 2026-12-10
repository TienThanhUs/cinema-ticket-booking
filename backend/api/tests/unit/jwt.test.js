import { describe, expect, it } from 'vitest';
import { signAccessToken, verifyAccessToken } from '../../src/utils/jwt.js';

const TEST_SECRET = 'unit-test-jwt-secret-key-at-least-32-bytes-long';
const SAMPLE_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  role: 'manager',
  cinemaId: '22222222-2222-4222-8222-222222222222',
  email: 'manager@cinema.vn',
};

describe('jwt utility', () => {
  it('signs and verifies a valid access token with expected claims', async () => {
    const token = await signAccessToken(SAMPLE_USER, { secret: TEST_SECRET });
    const claims = await verifyAccessToken(token, { secret: TEST_SECRET });

    expect(claims.id).toBe(SAMPLE_USER.id);
    expect(claims.role).toBe('manager');
    expect(claims.cinemaId).toBe(SAMPLE_USER.cinemaId);
    expect(claims.email).toBe(SAMPLE_USER.email);
  });

  it('sets token expiration to at most 15 minutes (900s) by default', async () => {
    const token = await signAccessToken(SAMPLE_USER, { secret: TEST_SECRET });
    const claims = await verifyAccessToken(token, { secret: TEST_SECRET });

    expect(claims.exp - claims.iat).toBeLessThanOrEqual(900);
    expect(claims.exp - claims.iat).toBeGreaterThan(0);
  });

  it('rejects an expired token', async () => {
    const token = await signAccessToken(SAMPLE_USER, {
      secret: TEST_SECRET,
      ttlSeconds: -10,
    });

    await expect(verifyAccessToken(token, { secret: TEST_SECRET })).rejects.toThrow();
  });

  it('rejects a token with tampered payload', async () => {
    const token = await signAccessToken(SAMPLE_USER, { secret: TEST_SECRET });
    const [header, , signature] = token.split('.');
    const fakePayload = Buffer.from(
      JSON.stringify({ sub: SAMPLE_USER.id, role: 'admin', iss: 'cinema-api', aud: 'cinema-web' })
    ).toString('base64url');

    await expect(
      verifyAccessToken(`${header}.${fakePayload}.${signature}`, { secret: TEST_SECRET })
    ).rejects.toThrow();
  });

  it('rejects a token signed with a different secret', async () => {
    const token = await signAccessToken(SAMPLE_USER, { secret: TEST_SECRET });

    await expect(
      verifyAccessToken(token, { secret: 'another-completely-different-secret-key-32-bytes' })
    ).rejects.toThrow();
  });

  it('rejects a token with wrong issuer', async () => {
    const token = await signAccessToken(SAMPLE_USER, {
      secret: TEST_SECRET,
      issuer: 'wrong-issuer',
    });

    await expect(
      verifyAccessToken(token, { secret: TEST_SECRET, issuer: 'cinema-api' })
    ).rejects.toThrow();
  });

  it('rejects a token with wrong audience', async () => {
    const token = await signAccessToken(SAMPLE_USER, {
      secret: TEST_SECRET,
      audience: 'wrong-audience',
    });

    await expect(
      verifyAccessToken(token, { secret: TEST_SECRET, audience: 'cinema-web' })
    ).rejects.toThrow();
  });

  it('rejects unsigned alg:none tokens', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        sub: SAMPLE_USER.id,
        role: 'admin',
        iss: 'cinema-api',
        aud: 'cinema-web',
        exp: Math.floor(Date.now() / 1000) + 600,
      })
    ).toString('base64url');

    await expect(
      verifyAccessToken(`${header}.${payload}.`, { secret: TEST_SECRET })
    ).rejects.toThrow();
  });

  it('rejects signing when secret is shorter than 32 characters', async () => {
    await expect(signAccessToken(SAMPLE_USER, { secret: 'too-short' })).rejects.toThrow(
      /at least 32 characters/
    );
  });
});
