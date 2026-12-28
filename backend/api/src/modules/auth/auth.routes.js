import { Router } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from '@cinema/shared';
import { authenticate } from '../../middlewares/authenticate.js';
import { createAuthRateLimiter, noStore, verifyOrigin } from '../../middlewares/security.js';
import { validate } from '../../middlewares/validate.js';
import { createAuthController } from './auth.controller.js';
import { createAuthService } from './auth.service.js';

export function createAuthRouter({
  authRepo,
  notificationClient,
  allowedOrigins,
  authRateLimitMax,
}) {
  const router = Router();
  const authService = createAuthService({ authRepo, notificationClient });
  const controller = createAuthController({ authService });

  const loginLimiter = createAuthRateLimiter({ max: authRateLimitMax });
  const forgotLimiter = createAuthRateLimiter({ max: authRateLimitMax });
  const checkOrigin = verifyOrigin(allowedOrigins);

  router.use(noStore);

  router.post('/register', validate({ body: registerSchema }), controller.register);
  router.post('/verify-email', validate({ body: verifyEmailSchema }), controller.verifyEmail);
  router.post(
    '/resend-verification',
    createAuthRateLimiter({ max: authRateLimitMax }),
    validate({ body: forgotPasswordSchema }),
    controller.resendVerification
  );
  router.post('/login', loginLimiter, validate({ body: loginSchema }), controller.login);
  router.post('/refresh', checkOrigin, controller.refresh);
  router.post('/logout', checkOrigin, controller.logout);
  router.post(
    '/forgot-password',
    forgotLimiter,
    validate({ body: forgotPasswordSchema }),
    controller.forgotPassword
  );
  router.post('/reset-password', validate({ body: resetPasswordSchema }), controller.resetPassword);

  router.get('/me', authenticate, controller.getMe);
  router.patch('/me', authenticate, validate({ body: updateProfileSchema }), controller.updateMe);
  router.post(
    '/change-password',
    authenticate,
    validate({ body: changePasswordSchema }),
    controller.changePassword
  );

  return router;
}
