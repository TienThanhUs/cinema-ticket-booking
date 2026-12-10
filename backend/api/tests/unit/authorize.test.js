import { describe, expect, it, vi } from 'vitest';
import { assertOwnershipOr404, authorize, scopeToCinema } from '../../src/middlewares/authorize.js';

describe('RBAC, scopeToCinema, and anti-IDOR helpers', () => {
  it('authorize rejects unauthenticated request with 401', () => {
    const next = vi.fn();
    authorize('admin')({}, {}, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0].status).toBe(401);
  });

  it('authorize rejects disallowed role with 403', () => {
    const next = vi.fn();
    authorize('admin', 'manager')({ user: { id: 'u1', role: 'customer' } }, {}, next);
    expect(next.mock.calls[0][0].status).toBe(403);
  });

  it('authorize allows permitted role', () => {
    const next = vi.fn();
    authorize('admin', 'manager')({ user: { id: 'u1', role: 'manager' } }, {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('scopeToCinema allows admin to access any cinema', async () => {
    const next = vi.fn();
    const req = { user: { id: 'u1', role: 'admin', cinemaId: null } };
    await scopeToCinema(() => 'cinema-b')(req, {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('scopeToCinema allows manager accessing own cinema and attaches scopedCinemaId', async () => {
    const next = vi.fn();
    const req = { user: { id: 'u2', role: 'manager', cinemaId: 'cinema-a' } };
    await scopeToCinema(() => 'cinema-a')(req, {}, next);
    expect(next).toHaveBeenCalledWith();
    expect(req.scopedCinemaId).toBe('cinema-a');
  });

  it('scopeToCinema blocks manager accessing another cinema with 403', async () => {
    const next = vi.fn();
    const req = { user: { id: 'u2', role: 'manager', cinemaId: 'cinema-a' } };
    await scopeToCinema(() => 'cinema-b')(req, {}, next);
    expect(next.mock.calls[0][0].status).toBe(403);
    expect(next.mock.calls[0][0].code).toBe('CINEMA_SCOPE_FORBIDDEN');
  });

  it('scopeToCinema blocks staff/manager without assigned cinemaId with 403', async () => {
    const next = vi.fn();
    const req = { user: { id: 'u3', role: 'staff', cinemaId: null } };
    await scopeToCinema()(req, {}, next);
    expect(next.mock.calls[0][0].status).toBe(403);
    expect(next.mock.calls[0][0].code).toBe('CINEMA_SCOPE_MISSING');
  });

  it('assertOwnershipOr404 allows owner and admin, throws 404 for another user (anti-IDOR)', () => {
    expect(() =>
      assertOwnershipOr404('user-1', { id: 'user-1', role: 'customer' }, 'đơn đặt chỗ')
    ).not.toThrow();

    expect(() =>
      assertOwnershipOr404('user-1', { id: 'admin-1', role: 'admin' }, 'đơn đặt chỗ')
    ).not.toThrow();

    try {
      assertOwnershipOr404('user-1', { id: 'user-2', role: 'customer' }, 'đơn đặt chỗ');
      expect.unreachable('Should have thrown 404');
    } catch (err) {
      expect(err.status).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    }
  });
});
