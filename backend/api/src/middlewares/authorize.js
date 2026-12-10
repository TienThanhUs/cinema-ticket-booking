import { AppError } from '../utils/errors.js';

export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new AppError({
          status: 401,
          code: 'UNAUTHORIZED',
          title: 'Chưa xác thực',
          detail: 'Vui lòng đăng nhập để tiếp tục.',
        })
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError({
          status: 403,
          code: 'FORBIDDEN',
          title: 'Không có quyền truy cập',
          detail: 'Tài khoản của bạn không có quyền thực hiện thao tác này.',
        })
      );
    }

    return next();
  };
}

export function scopeToCinema(getTargetCinemaId) {
  return async (req, _res, next) => {
    if (!req.user) {
      return next(
        new AppError({
          status: 401,
          code: 'UNAUTHORIZED',
          title: 'Chưa xác thực',
          detail: 'Vui lòng đăng nhập để tiếp tục.',
        })
      );
    }

    if (req.user.role === 'admin') {
      return next();
    }

    if (!['staff', 'manager'].includes(req.user.role)) {
      return next(
        new AppError({
          status: 403,
          code: 'FORBIDDEN',
          title: 'Không có quyền truy cập',
          detail: 'Tài khoản của bạn không thuộc quyền vận hành cụm rạp.',
        })
      );
    }

    if (!req.user.cinemaId) {
      return next(
        new AppError({
          status: 403,
          code: 'CINEMA_SCOPE_MISSING',
          title: 'Tài khoản chưa được gắn cụm rạp',
          detail: 'Vui lòng liên hệ quản trị viên để gắn cụm rạp quản lý.',
        })
      );
    }

    req.scopedCinemaId = req.user.cinemaId;

    if (typeof getTargetCinemaId === 'function') {
      try {
        const targetCinemaId = await getTargetCinemaId(req);
        if (targetCinemaId && targetCinemaId !== req.user.cinemaId) {
          return next(
            new AppError({
              status: 403,
              code: 'CINEMA_SCOPE_FORBIDDEN',
              title: 'Không có quyền trên cụm rạp này',
              detail: 'Bạn chỉ được phép thao tác dữ liệu thuộc cụm rạp được phân công.',
            })
          );
        }
      } catch (err) {
        return next(err);
      }
    }

    return next();
  };
}

export function assertOwnershipOr404(resourceUserId, reqUser, resourceLabel = 'tài nguyên') {
  if (!reqUser) {
    throw new AppError({
      status: 401,
      code: 'UNAUTHORIZED',
      title: 'Chưa xác thực',
      detail: 'Vui lòng đăng nhập để tiếp tục.',
    });
  }

  if (reqUser.role === 'admin') {
    return;
  }

  if (!resourceUserId || String(resourceUserId) !== String(reqUser.id)) {
    throw new AppError({
      status: 404,
      code: 'NOT_FOUND',
      title: 'Không tìm thấy dữ liệu',
      detail: `Không tìm thấy ${resourceLabel} yêu cầu.`,
    });
  }
}
