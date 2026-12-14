import { AppError } from '../utils/errors.js';
import { verifyAccessToken } from '../utils/jwt.js';

export async function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(
      new AppError({
        status: 401,
        code: 'UNAUTHORIZED',
        title: 'Chưa xác thực',
        detail: 'Vui lòng đăng nhập để tiếp tục.',
      })
    );
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return next(
      new AppError({
        status: 401,
        code: 'UNAUTHORIZED',
        title: 'Chưa xác thực',
        detail: 'Token xác thực không hợp lệ.',
      })
    );
  }

  try {
    req.user = await verifyAccessToken(token);
    return next();
  } catch {
    return next(
      new AppError({
        status: 401,
        code: 'INVALID_TOKEN',
        title: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
        detail: 'Access token không hợp lệ hoặc đã hết hạn.',
      })
    );
  }
}
