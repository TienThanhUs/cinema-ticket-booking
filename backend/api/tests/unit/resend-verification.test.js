import { describe, expect, it, vi } from 'vitest';
import { createAuthService } from '../../src/modules/auth/auth.service.js';

describe('resend verification', () => {
  it('sends a new token only for active, unverified accounts', async () => {
    const authRepo = {
      findUserByEmail: vi.fn(),
      createAuthToken: vi.fn(),
    };
    const notificationClient = { sendVerificationEmail: vi.fn() };
    const service = createAuthService({ authRepo, notificationClient });
    const email = 'test@example.com';
    authRepo.findUserByEmail.mockResolvedValueOnce(null);
    const absent = await service.resendVerification({ email });
    authRepo.findUserByEmail.mockResolvedValueOnce({
      id: '1',
      is_active: true,
      email_verified_at: new Date(),
    });
    expect(await service.resendVerification({ email })).toEqual(absent);
    expect(notificationClient.sendVerificationEmail).not.toHaveBeenCalled();
    authRepo.findUserByEmail.mockResolvedValueOnce({
      id: '1',
      email,
      full_name: 'Test',
      is_active: true,
    });
    expect(await service.resendVerification({ email, requestId: 'request' })).toEqual(absent);
    expect(authRepo.createAuthToken).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: '1',
        type: 'verify_email',
        tokenHash: expect.any(String),
      })
    );
    expect(notificationClient.sendVerificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        email,
        token: expect.any(String),
        requestId: 'request',
      })
    );
  });
});
