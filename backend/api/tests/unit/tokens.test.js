import { describe, expect, it } from 'vitest';
import { toUserDto } from '../../src/modules/auth/auth.dto.js';
import { mapPgError } from '../../src/utils/errors.js';
import { generateOpaqueToken, hashToken, safeEqualString } from '../../src/utils/tokens.js';

describe('tokens, dto, and error helpers', () => {
  it('generates 64-character hex tokens by default', () => {
    const token = generateOpaqueToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
  });

  it('generates unique opaque tokens across calls', () => {
    const t1 = generateOpaqueToken();
    const t2 = generateOpaqueToken();
    expect(t1).not.toBe(t2);
  });

  it('hashes tokens deterministically with SHA-256', () => {
    const h1 = hashToken('sample-refresh-token');
    const h2 = hashToken('sample-refresh-token');
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
  });

  it('produces different hashes for different tokens', () => {
    expect(hashToken('token-a')).not.toBe(hashToken('token-b'));
  });

  it('throws when hashing an empty string', () => {
    expect(() => hashToken('')).toThrow();
  });

  it('compares strings in constant time with safeEqualString', () => {
    expect(safeEqualString('secret-123', 'secret-123')).toBe(true);
    expect(safeEqualString('secret-123', 'secret-124')).toBe(false);
    expect(safeEqualString('short', 'much-longer')).toBe(false);
    expect(safeEqualString(null, 'abc')).toBe(false);
  });

  it('strips password_hash and sensitive fields in toUserDto', () => {
    const dto = toUserDto({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'user@cinema.vn',
      password_hash: '$2b$10$secret',
      token_hash: 'abcdef',
      full_name: 'Nguyễn Văn A',
      phone: '0912345678',
      role: 'customer',
      cinema_id: null,
      email_verified_at: new Date('2026-12-10T10:00:00Z'),
      is_active: true,
      created_at: new Date('2026-12-10T09:00:00Z'),
      updated_at: new Date('2026-12-10T10:00:00Z'),
    });

    expect(dto).not.toHaveProperty('password_hash');
    expect(dto).not.toHaveProperty('token_hash');
    expect(dto.fullName).toBe('Nguyễn Văn A');
    expect(dto.isActive).toBe(true);
  });

  it('maps PostgreSQL constraint errors to standard HTTP statuses', () => {
    expect(mapPgError({ code: '23505' })?.status).toBe(409);
    expect(mapPgError({ code: '23503' })?.status).toBe(409);
    expect(mapPgError({ code: '23514' })?.status).toBe(422);
    expect(mapPgError({ code: '23502' })?.status).toBe(422);
    expect(mapPgError({ code: '99999' })).toBeNull();
  });
});
