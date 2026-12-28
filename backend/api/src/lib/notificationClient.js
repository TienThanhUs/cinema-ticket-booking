import { env } from '../config/env.js';

export function createNotificationClient({
  sendRequest = null,
  frontendUrl = env.FRONTEND_URL,
  logger = null,
} = {}) {
  async function postNotification(path, payload, requestId) {
    if (!sendRequest) {
      if (logger && env.NODE_ENV === 'development') {
        logger.info(
          { path, email: payload.email },
          'Notification service client not configured; skipped HTTP dispatch'
        );
      }
      return { delivered: false, mode: 'stub' };
    }

    try {
      const res = await sendRequest(path, {
        scope: 'auth:email',
        timeoutMs: 20000,
        requestId,
        body: payload,
      });
      await res.body?.cancel();
      return { delivered: res.ok, status: res.status, mode: 'http' };
    } catch (err) {
      if (logger) {
        logger.warn({ err, path }, 'Failed to dispatch notification');
      }
      return { delivered: false, mode: 'http-error' };
    }
  }

  return {
    async sendVerificationEmail({ email, fullName, token, requestId }) {
      const verifyUrl = `${frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
      return postNotification(
        '/internal/v1/notifications/verify-email',
        { email, fullName, verifyUrl },
        requestId
      );
    },

    async sendPasswordResetEmail({ email, fullName, token, requestId }) {
      const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
      return postNotification(
        '/internal/v1/notifications/reset-password',
        { email, fullName, resetUrl },
        requestId
      );
    },
  };
}
