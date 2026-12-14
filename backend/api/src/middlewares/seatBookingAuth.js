import { createHash, createHmac, randomBytes } from 'node:crypto';
import { jwtVerify } from 'jose';
import { HttpError } from '@cinema/shared/server/http';

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function hashClientIp(ip, secret) {
  return createHmac('sha256', secret)
    .update(ip || 'unknown')
    .digest('hex');
}

export function generateOpaqueToken(bytes = 24) {
  return randomBytes(bytes).toString('base64url');
}

/**
 * Extracts optional authenticated user from Authorization Bearer JWT.
 * - If Authorization header is absent: req.seatBookingUser = null (guest flow).
 * - If Authorization header is present: verifies HS256 JWT (rejects alg: none) and sets req.seatBookingUser.
 * - Also respects req.user if upstream auth middleware already populated it.
 */
export function extractOptionalUser(jwtSecret) {
  const key = new TextEncoder().encode(jwtSecret);
  return async (req, _res, next) => {
    if (req.user?.id) {
      req.seatBookingUser = { id: String(req.user.id) };
      return next();
    }
    const authHeader = req.get('authorization');
    if (!authHeader) {
      req.seatBookingUser = null;
      return next();
    }
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match) {
      return next(new HttpError(401, 'Token xác thực không hợp lệ'));
    }
    try {
      const { payload } = await jwtVerify(match[1], key, {
        algorithms: ['HS256'],
        requiredClaims: ['sub', 'exp'],
      });
      if (!payload.sub) {
        return next(new HttpError(401, 'Token xác thực không hợp lệ'));
      }
      req.seatBookingUser = { id: String(payload.sub) };
      return next();
    } catch {
      return next(new HttpError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn'));
    }
  };
}
