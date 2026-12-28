import { env } from '../../config/env.js';

export const REFRESH_COOKIE_NAME = 'refreshToken';
const REFRESH_COOKIE_PATH = '/api/v1/auth';

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

function getClearCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  };
}

export function createAuthController({ authService }) {
  return {
    async register(req, res, next) {
      try {
        const result = await authService.register({
          ...req.validated.body,
          requestId: req.id,
        });
        return res.status(201).json({ data: result });
      } catch (err) {
        return next(err);
      }
    },

    async resendVerification(req, res, next) {
      try {
        const result = await authService.resendVerification({
          ...req.validated.body,
          requestId: req.id,
        });
        return res.status(200).json({ data: result });
      } catch (err) {
        return next(err);
      }
    },

    async verifyEmail(req, res, next) {
      try {
        const result = await authService.verifyEmail(req.validated.body);
        return res.status(200).json({ data: result });
      } catch (err) {
        return next(err);
      }
    },

    async login(req, res, next) {
      try {
        const { accessToken, refreshToken, expiresIn, user } = await authService.login(
          req.validated.body
        );
        res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
        return res.status(200).json({
          data: {
            accessToken,
            expiresIn,
            user,
          },
        });
      } catch (err) {
        return next(err);
      }
    },

    async refresh(req, res, next) {
      try {
        const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
        const { accessToken, refreshToken, expiresIn, user } = await authService.refresh({
          rawRefreshToken,
        });
        res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
        return res.status(200).json({
          data: {
            accessToken,
            expiresIn,
            user,
          },
        });
      } catch (err) {
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        return next(err);
      }
    },

    async logout(req, res, next) {
      try {
        const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
        const result = await authService.logout({ rawRefreshToken });
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        return res.status(200).json({ data: result });
      } catch (err) {
        return next(err);
      }
    },

    async forgotPassword(req, res, next) {
      try {
        const result = await authService.forgotPassword({
          ...req.validated.body,
          requestId: req.id,
        });
        return res.status(200).json({ data: result });
      } catch (err) {
        return next(err);
      }
    },

    async resetPassword(req, res, next) {
      try {
        const result = await authService.resetPassword(req.validated.body);
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        return res.status(200).json({ data: result });
      } catch (err) {
        return next(err);
      }
    },

    async changePassword(req, res, next) {
      try {
        const result = await authService.changePassword({
          userId: req.user.id,
          ...req.validated.body,
        });
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        return res.status(200).json({ data: result });
      } catch (err) {
        return next(err);
      }
    },

    async getMe(req, res, next) {
      try {
        const user = await authService.getMe({ userId: req.user.id });
        return res.status(200).json({ data: user });
      } catch (err) {
        return next(err);
      }
    },

    async updateMe(req, res, next) {
      try {
        const user = await authService.updateMe({
          userId: req.user.id,
          ...req.validated.body,
        });
        return res.status(200).json({ data: user });
      } catch (err) {
        return next(err);
      }
    },
  };
}
