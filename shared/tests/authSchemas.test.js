import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  createUserSchema,
  listUsersQuerySchema,
  registerSchema,
} from '../src/schemas/index.js';

describe('shared Auth & Users Zod schemas', () => {
  it('accepts valid registration payload and normalizes email', () => {
    const result = registerSchema.safeParse({
      email: '  TestUser@Cinema.VN ',
      password: 'Password123',
      fullName: 'Nguyễn Hồ Quang Tiến',
      phone: '0912345678',
    });

    expect(result.success).toBe(true);
    expect(result.data.email).toBe('testuser@cinema.vn');
  });

  it('rejects weak password missing uppercase or digit', () => {
    const res1 = registerSchema.safeParse({
      email: 'a@cinema.vn',
      password: 'password123',
      fullName: 'Nguyễn A',
    });
    const res2 = registerSchema.safeParse({
      email: 'a@cinema.vn',
      password: 'PasswordOnly',
      fullName: 'Nguyễn A',
    });

    expect(res1.success).toBe(false);
    expect(res2.success).toBe(false);
  });

  it('rejects invalid Vietnamese phone number', () => {
    const result = registerSchema.safeParse({
      email: 'a@cinema.vn',
      password: 'Password123',
      fullName: 'Nguyễn A',
      phone: '12345',
    });
    expect(result.success).toBe(false);
  });

  it('rejects changePassword when newPassword equals currentPassword', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'Password123',
      newPassword: 'Password123',
    });
    expect(result.success).toBe(false);
  });

  it('enforces pageSize <= 100 in listUsersQuerySchema', () => {
    const valid = listUsersQuerySchema.safeParse({ page: '2', pageSize: '50' });
    const tooLarge = listUsersQuerySchema.safeParse({ page: '1', pageSize: '500' });

    expect(valid.success).toBe(true);
    expect(valid.data.page).toBe(2);
    expect(valid.data.pageSize).toBe(50);
    expect(tooLarge.success).toBe(false);
  });

  it('blocks SQL injection attempts in sort parameter via allow-list', () => {
    const sqli = listUsersQuerySchema.safeParse({ sort: 'createdAt; DROP TABLE users --' });
    expect(sqli.success).toBe(false);
  });

  it('requires cinemaId when creating staff or manager', () => {
    const staffMissingCinema = createUserSchema.safeParse({
      email: 'staff@cinema.vn',
      password: 'Password123',
      fullName: 'Nhân Viên A',
      role: 'staff',
    });
    expect(staffMissingCinema.success).toBe(false);
  });

  it('allows creating admin without cinemaId', () => {
    const adminUser = createUserSchema.safeParse({
      email: 'admin@cinema.vn',
      password: 'Password123',
      fullName: 'Quản Trị Viên',
      role: 'admin',
    });
    expect(adminUser.success).toBe(true);
  });
});
