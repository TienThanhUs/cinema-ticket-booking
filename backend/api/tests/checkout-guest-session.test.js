import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { getGuestSession, setGuestSession } from '../src/modules/checkout-routes.js';

describe('checkout guest session', () => {
  it.each([24, 32])('accepts a %i-byte hold token as the guest cookie', (bytes) => {
    const token = randomBytes(bytes).toString('base64url');
    const res = { cookie: vi.fn() };

    expect(setGuestSession(res, token, { secure: false })).toBe(token);
    expect(res.cookie).toHaveBeenCalledWith(
      'cinema_guest',
      token,
      expect.objectContaining({ httpOnly: true, secure: false, sameSite: 'strict' })
    );
    expect(getGuestSession({ cookies: { cinema_guest: token } }, res)).toBe(token);
  });

  it('rejects malformed guest cookie tokens', () => {
    expect(() => setGuestSession({ cookie: vi.fn() }, 'not-a-token')).toThrow(
      'Token phiên khách không hợp lệ'
    );
  });
});
