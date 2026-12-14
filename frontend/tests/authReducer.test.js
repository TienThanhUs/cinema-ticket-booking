import { describe, expect, it } from 'vitest';
import { AUTH_ACTIONS, authReducer, initialAuthState } from '../src/features/auth/authReducer';

const SAMPLE_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'tien@cinema.vn',
  fullName: 'Nguyễn Hồ Quang Tiến',
  role: 'admin',
};

describe('authReducer (pure function)', () => {
  it('starts in loading status with null user and null error', () => {
    expect(initialAuthState).toEqual({
      status: 'loading',
      user: null,
      error: null,
    });
  });

  it('transitions to authenticated on AUTH_AUTHENTICATED', () => {
    const next = authReducer(initialAuthState, {
      type: AUTH_ACTIONS.AUTHENTICATED,
      payload: SAMPLE_USER,
    });
    expect(next.status).toBe('authenticated');
    expect(next.user).toEqual(SAMPLE_USER);
    expect(next.error).toBeNull();
  });

  it('transitions to unauthenticated and clears user on AUTH_UNAUTHENTICATED', () => {
    const loggedIn = { status: 'authenticated', user: SAMPLE_USER, error: null };
    const next = authReducer(loggedIn, {
      type: AUTH_ACTIONS.UNAUTHENTICATED,
      payload: 'Phiên đăng nhập đã hết hạn',
    });
    expect(next.status).toBe('unauthenticated');
    expect(next.user).toBeNull();
    expect(next.error).toBe('Phiên đăng nhập đã hết hạn');
  });

  it('transitions back to loading and clears error on AUTH_LOADING', () => {
    const prev = { status: 'unauthenticated', user: null, error: 'Lỗi cũ' };
    const next = authReducer(prev, { type: AUTH_ACTIONS.LOADING });
    expect(next.status).toBe('loading');
    expect(next.error).toBeNull();
  });

  it('merges partial user profile updates on AUTH_UPDATE_USER without mutating state', () => {
    const prev = { status: 'authenticated', user: SAMPLE_USER, error: null };
    const next = authReducer(prev, {
      type: AUTH_ACTIONS.UPDATE_USER,
      payload: { fullName: 'Quang Tiến Updated', phone: '0912345678' },
    });

    expect(next.user.fullName).toBe('Quang Tiến Updated');
    expect(next.user.phone).toBe('0912345678');
    expect(next.user.email).toBe('tien@cinema.vn');
    expect(prev.user.fullName).toBe('Nguyễn Hồ Quang Tiến');
  });

  it('ignores AUTH_UPDATE_USER when user is null', () => {
    const prev = { status: 'unauthenticated', user: null, error: null };
    const next = authReducer(prev, {
      type: AUTH_ACTIONS.UPDATE_USER,
      payload: { fullName: 'Ignored' },
    });
    expect(next).toBe(prev);
  });

  it('sets and clears error messages cleanly', () => {
    const withErr = authReducer(initialAuthState, {
      type: AUTH_ACTIONS.SET_ERROR,
      payload: 'Sai thông tin',
    });
    expect(withErr.error).toBe('Sai thông tin');

    const cleared = authReducer(withErr, { type: AUTH_ACTIONS.CLEAR_ERROR });
    expect(cleared.error).toBeNull();
  });

  it('returns existing state for unknown action types', () => {
    const next = authReducer(initialAuthState, { type: 'UNKNOWN_ACTION' });
    expect(next).toBe(initialAuthState);
  });
});
