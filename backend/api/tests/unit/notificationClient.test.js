import { describe, expect, it, vi } from 'vitest';
import { createNotificationClient } from '../../src/lib/notificationClient.js';

describe('createNotificationClient', () => {
  it('returns stub result when sendRequest is not configured', async () => {
    const client = createNotificationClient({ frontendUrl: 'http://localhost:5173' });
    const res = await client.sendVerificationEmail({
      email: 'user@cinema.vn',
      fullName: 'Nguyễn Văn A',
      token: 'abc',
      requestId: 'req-1',
    });
    expect(res).toEqual({ delivered: false, mode: 'stub' });
  });

  it('dispatches verification and reset password emails via serviceClient', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    const sendRequest = vi.fn().mockResolvedValue({ ok: true, status: 202, body: { cancel } });
    const client = createNotificationClient({
      sendRequest,
      frontendUrl: 'https://cinema.vn',
    });

    const verifyRes = await client.sendVerificationEmail({
      email: 'user@cinema.vn',
      fullName: 'Nguyễn Văn A',
      token: 'tok 1',
      requestId: 'req-verify',
    });
    expect(verifyRes).toEqual({ delivered: true, status: 202, mode: 'http' });
    expect(sendRequest).toHaveBeenCalledWith('/internal/v1/notifications/verify-email', {
      scope: 'auth:email',
      timeoutMs: 20000,
      requestId: 'req-verify',
      body: {
        email: 'user@cinema.vn',
        fullName: 'Nguyễn Văn A',
        verifyUrl: 'https://cinema.vn/verify-email?token=tok%201',
      },
    });

    const resetRes = await client.sendPasswordResetEmail({
      email: 'user@cinema.vn',
      fullName: 'Nguyễn Văn A',
      token: 'rst-2',
      requestId: 'req-reset',
    });
    expect(resetRes).toEqual({ delivered: true, status: 202, mode: 'http' });
    expect(sendRequest).toHaveBeenLastCalledWith('/internal/v1/notifications/reset-password', {
      scope: 'auth:email',
      timeoutMs: 20000,
      requestId: 'req-reset',
      body: {
        email: 'user@cinema.vn',
        fullName: 'Nguyễn Văn A',
        resetUrl: 'https://cinema.vn/reset-password?token=rst-2',
      },
    });
  });

  it('catches dispatch errors and returns http-error without throwing', async () => {
    const warn = vi.fn();
    const sendRequest = vi.fn().mockRejectedValue(new Error('network down'));
    const client = createNotificationClient({
      sendRequest,
      frontendUrl: 'https://cinema.vn',
      logger: { warn },
    });

    const res = await client.sendVerificationEmail({
      email: 'user@cinema.vn',
      fullName: 'Nguyễn Văn A',
      token: 'tok',
      requestId: 'req-err',
    });
    expect(res).toEqual({ delivered: false, mode: 'http-error' });
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
