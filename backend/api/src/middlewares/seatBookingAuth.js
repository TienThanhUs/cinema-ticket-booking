import { createHash, createHmac, randomBytes } from 'node:crypto';
import { HttpError } from '@cinema/shared/server/http';
import { verifyAccessToken } from '../utils/jwt.js';

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function isOwnerMatch(row, { userId, token, tokenHashColumn }) {
  if (userId && row.user_id === userId) return true;
  return Boolean(!row.user_id && token && row[tokenHashColumn] === hashToken(token));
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
 * Optional-auth wrapper around the team's verifyAccessToken() utility.
 * - If Authorization header is absent: req.seatBookingUser = null (guest flow).
 * - If Authorization header is present: verifies JWT (HS256, iss, aud, exp, role) and sets req.seatBookingUser.
 * - Also respects req.user if upstream authenticate middleware already populated it.
 */
export function extractOptionalUser() {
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
      const user = await verifyAccessToken(match[1]);
      req.seatBookingUser = { id: String(user.id), role: user.role };
      return next();
    } catch {
      return next(new HttpError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn'));
    }
  };
}
