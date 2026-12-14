import { env } from '../config/env.js';

export function createNotificationClient({
  serviceUrl = env.NOTIFICATION_SERVICE_URL,
  apiKey = env.SERVICE_API_KEY,
  frontendUrl = env.FRONTEND_URL,
  logger = null,
} = {}) {
  async function postNotification(path, payload, requestId) {
    if (!serviceUrl) {
      if (logger && env.NODE_ENV === 'development') {
        logger.info(
          { path, email: payload.email },
          'Notification service not configured; skipped HTTP dispatch'
        );
      }
      return { delivered: false, mode: 'stub' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${serviceUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          ...(requestId ? { 'x-request-id': requestId } : {}),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      return { delivered: res.ok, status: res.status, mode: 'http' };
    } catch (err) {
      if (logger) {
        logger.warn({ err, path }, 'Failed to dispatch notification');
      }
      return { delivered: false, mode: 'http-error' };
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    async sendVerificationEmail({ email, fullName, token, requestId }) {
      const verifyUrl = `${frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
      return postNotification(
        '/api/v1/notifications/verify-email',
        { email, fullName, verifyUrl },
        requestId
      );
    },

    async sendPasswordResetEmail({ email, fullName, token, requestId }) {
      const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
      return postNotification(
        '/api/v1/notifications/reset-password',
        { email, fullName, resetUrl },
        requestId
      );
    },
  };
}
