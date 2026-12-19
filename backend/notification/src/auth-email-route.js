import { resetPasswordNotificationSchema, verifyEmailNotificationSchema } from '@cinema/shared';
import { HttpError, validated } from '@cinema/shared/server/http';
import { serviceGuard } from '@cinema/shared/server/service-config';

export function mountAuthEmailRoutes(app, { key, publicKey, authEmail }) {
  const guard = serviceGuard({
    key,
    publicKey,
    audience: 'notification',
    scope: 'auth:email',
  });

  app.post('/internal/v1/notifications/verify-email', guard, async (req, res) => {
    const payload = validated(verifyEmailNotificationSchema, req.body);
    if (!authEmail) throw new HttpError(503, 'Dịch vụ gửi email chưa sẵn sàng');
    await authEmail.sendVerificationEmail(payload);
    return res.status(202).json({ data: { accepted: true } });
  });

  app.post('/internal/v1/notifications/reset-password', guard, async (req, res) => {
    const payload = validated(resetPasswordNotificationSchema, req.body);
    if (!authEmail) throw new HttpError(503, 'Dịch vụ gửi email chưa sẵn sàng');
    await authEmail.sendPasswordResetEmail(payload);
    return res.status(202).json({ data: { accepted: true } });
  });
}
