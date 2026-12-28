import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { signAccessToken } from '../../utils/jwt.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { generateOpaqueToken, hashToken } from '../../utils/tokens.js';
import { toUserDto } from './auth.dto.js';

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

export function createAuthService({ authRepo, notificationClient }) {
  function getRefreshExpiryDate() {
    return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  }

  return {
    async register({ email, password, fullName, phone, requestId }) {
      const existing = await authRepo.findUserByEmail(email);
      if (existing) {
        throw new AppError({
          status: 409,
          code: 'EMAIL_EXISTS',
          title: 'Email đã được sử dụng',
          detail: 'Địa chỉ email này đã được đăng ký tài khoản.',
        });
      }

      const passwordHash = await hashPassword(password);
      const user = await authRepo.createUser({
        email,
        passwordHash,
        fullName,
        phone,
        role: 'customer',
        isActive: true,
        emailVerifiedAt: null,
      });

      const rawToken = generateOpaqueToken(32);
      await authRepo.createAuthToken({
        userId: user.id,
        type: 'verify_email',
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
      });

      await notificationClient.sendVerificationEmail({
        email: user.email,
        fullName: user.full_name,
        token: rawToken,
        requestId,
      });

      return {
        user: toUserDto(user),
        message: 'Đăng ký thành công. Vui lòng kiểm tra email để xác thực tài khoản.',
      };
    },

    async resendVerification({ email, requestId }) {
      const user = await authRepo.findUserByEmail(email);
      if (user && user.is_active && !user.email_verified_at) {
        const rawToken = generateOpaqueToken(32);
        await authRepo.createAuthToken({
          userId: user.id,
          type: 'verify_email',
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
        });
        await notificationClient.sendVerificationEmail({
          email: user.email,
          fullName: user.full_name,
          token: rawToken,
          requestId,
        });
      }
      return { message: 'Nếu tài khoản hợp lệ và chưa xác thực, bạn sẽ nhận được email xác thực.' };
    },

    async verifyEmail({ token }) {
      const consumed = await authRepo.consumeAuthToken({
        type: 'verify_email',
        tokenHash: hashToken(token),
      });

      if (!consumed) {
        throw new AppError({
          status: 400,
          code: 'INVALID_VERIFICATION_TOKEN',
          title: 'Mã xác thực không hợp lệ',
          detail: 'Mã xác thực email không hợp lệ hoặc đã hết hạn.',
        });
      }

      await authRepo.markEmailVerified(consumed.user_id);
      return {
        message: 'Xác thực email thành công. Bạn có thể đăng nhập ngay bây giờ.',
      };
    },

    async login({ email, password }) {
      const user = await authRepo.findUserByEmail(email);
      if (!user) {
        throw new AppError({
          status: 401,
          code: 'INVALID_CREDENTIALS',
          title: 'Đăng nhập thất bại',
          detail: 'Email hoặc mật khẩu không chính xác.',
        });
      }

      const validPassword = await verifyPassword(password, user.password_hash);
      if (!validPassword) {
        throw new AppError({
          status: 401,
          code: 'INVALID_CREDENTIALS',
          title: 'Đăng nhập thất bại',
          detail: 'Email hoặc mật khẩu không chính xác.',
        });
      }

      if (!user.is_active) {
        throw new AppError({
          status: 403,
          code: 'ACCOUNT_LOCKED',
          title: 'Tài khoản đã bị khóa',
          detail: 'Tài khoản của bạn hiện đang bị khóa. Vui lòng liên hệ quản trị viên.',
        });
      }

      if (!user.email_verified_at) {
        throw new AppError({
          status: 403,
          code: 'EMAIL_NOT_VERIFIED',
          title: 'Email chưa được xác thực',
          detail: 'Vui lòng xác thực địa chỉ email trước khi đăng nhập.',
        });
      }

      const userDto = toUserDto(user);
      const accessToken = await signAccessToken(userDto);
      const rawRefreshToken = generateOpaqueToken(32);
      const familyId = crypto.randomUUID();

      await authRepo.createRefreshToken({
        userId: user.id,
        familyId,
        tokenHash: hashToken(rawRefreshToken),
        expiresAt: getRefreshExpiryDate(),
      });

      return {
        accessToken,
        refreshToken: rawRefreshToken,
        expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
        user: userDto,
      };
    },

    async refresh({ rawRefreshToken }) {
      if (!rawRefreshToken) {
        throw new AppError({
          status: 401,
          code: 'MISSING_REFRESH_TOKEN',
          title: 'Thiếu refresh token',
          detail: 'Phiên đăng nhập không tồn tại. Vui lòng đăng nhập lại.',
        });
      }

      const tokenHash = hashToken(rawRefreshToken);
      const existing = await authRepo.findRefreshTokenByHash(tokenHash);

      if (!existing) {
        throw new AppError({
          status: 401,
          code: 'INVALID_REFRESH_TOKEN',
          title: 'Refresh token không hợp lệ',
          detail: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
        });
      }

      if (existing.revoked_at) {
        await authRepo.revokeTokenFamily(existing.family_id);
        throw new AppError({
          status: 401,
          code: 'REFRESH_TOKEN_REUSED',
          title: 'Phát hiện sử dụng lại refresh token',
          detail: 'Phiên đăng nhập đã bị thu hồi để đảm bảo an toàn. Vui lòng đăng nhập lại.',
        });
      }

      if (new Date(existing.expires_at).getTime() <= Date.now()) {
        await authRepo.revokeTokenFamily(existing.family_id);
        throw new AppError({
          status: 401,
          code: 'REFRESH_TOKEN_EXPIRED',
          title: 'Phiên đăng nhập đã hết hạn',
          detail: 'Refresh token đã hết hạn. Vui lòng đăng nhập lại.',
        });
      }

      const user = await authRepo.findUserById(existing.user_id);
      if (!user || !user.is_active) {
        await authRepo.revokeTokenFamily(existing.family_id);
        throw new AppError({
          status: 401,
          code: 'ACCOUNT_UNAVAILABLE',
          title: 'Tài khoản không khả dụng',
          detail: 'Tài khoản đã bị khóa hoặc không còn tồn tại.',
        });
      }

      const nextRawRefreshToken = generateOpaqueToken(32);
      await authRepo.rotateRefreshToken({
        currentTokenId: existing.id,
        nextToken: {
          userId: user.id,
          familyId: existing.family_id,
          tokenHash: hashToken(nextRawRefreshToken),
          expiresAt: getRefreshExpiryDate(),
        },
      });

      const userDto = toUserDto(user);
      const accessToken = await signAccessToken(userDto);

      return {
        accessToken,
        refreshToken: nextRawRefreshToken,
        expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
        user: userDto,
      };
    },

    async logout({ rawRefreshToken }) {
      if (!rawRefreshToken) {
        return { message: 'Đăng xuất thành công.' };
      }

      const existing = await authRepo.findRefreshTokenByHash(hashToken(rawRefreshToken));
      if (existing) {
        await authRepo.revokeTokenFamily(existing.family_id);
      }

      return { message: 'Đăng xuất thành công.' };
    },

    async forgotPassword({ email, requestId }) {
      const user = await authRepo.findUserByEmail(email);
      if (user && user.is_active) {
        const rawToken = generateOpaqueToken(32);
        await authRepo.createAuthToken({
          userId: user.id,
          type: 'reset_password',
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        });

        await notificationClient.sendPasswordResetEmail({
          email: user.email,
          fullName: user.full_name,
          token: rawToken,
          requestId,
        });
      }

      return {
        message: 'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.',
      };
    },

    async resetPassword({ token, newPassword }) {
      const consumed = await authRepo.consumeAuthToken({
        type: 'reset_password',
        tokenHash: hashToken(token),
      });

      if (!consumed) {
        throw new AppError({
          status: 400,
          code: 'INVALID_RESET_TOKEN',
          title: 'Mã đặt lại mật khẩu không hợp lệ',
          detail: 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
        });
      }

      const passwordHash = await hashPassword(newPassword);
      await authRepo.updateUserPassword(consumed.user_id, passwordHash);
      await authRepo.revokeAllUserRefreshTokens(consumed.user_id);

      return {
        message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.',
      };
    },

    async changePassword({ userId, currentPassword, newPassword }) {
      const user = await authRepo.findUserById(userId);
      if (!user) {
        throw new AppError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Không tìm thấy tài khoản',
          detail: 'Tài khoản không tồn tại.',
        });
      }

      const validCurrent = await verifyPassword(currentPassword, user.password_hash);
      if (!validCurrent) {
        throw new AppError({
          status: 400,
          code: 'INVALID_CURRENT_PASSWORD',
          title: 'Mật khẩu hiện tại không đúng',
          detail: 'Vui lòng nhập đúng mật khẩu hiện tại.',
        });
      }

      const passwordHash = await hashPassword(newPassword);
      await authRepo.updateUserPassword(userId, passwordHash);
      await authRepo.revokeAllUserRefreshTokens(userId);

      return {
        message: 'Đổi mật khẩu thành công. Các phiên đăng nhập cũ đã được thu hồi.',
      };
    },

    async getMe({ userId }) {
      const user = await authRepo.findUserById(userId);
      if (!user) {
        throw new AppError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Không tìm thấy tài khoản',
          detail: 'Tài khoản không tồn tại.',
        });
      }
      return toUserDto(user);
    },

    async updateMe({ userId, fullName, phone }) {
      const updated = await authRepo.updateUserProfile(userId, { fullName, phone });
      if (!updated) {
        throw new AppError({
          status: 404,
          code: 'USER_NOT_FOUND',
          title: 'Không tìm thấy tài khoản',
          detail: 'Tài khoản không tồn tại.',
        });
      }
      return toUserDto(updated);
    },
  };
}
